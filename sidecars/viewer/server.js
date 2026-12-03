const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const url = require('url');

const agyRoot = path.join(os.homedir(), '.gemini', 'antigravity');
const brainDir = path.join(agyRoot, 'brain');
const annotationsDir = path.join(agyRoot, 'annotations');
const port = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0) || 38290;
const htmlPath = path.join(__dirname, 'index.html');

const SCALE_CONFIG = {
  '512k': { limit: 512000, label: '512k' },
  '1024k': { limit: 1024000, label: '1024k' }
};

// Per-file parse cache keyed by logPath -> { mtimeMs, size, parsed }
const parseCache = new Map();

function listAllConversations() {
  if (!fs.existsSync(brainDir)) return [];
  try {
    const entries = fs.readdirSync(brainDir, { withFileTypes: true });
    const list = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const id = entry.name;
      if (id === 'tempmediaStorage' || id.startsWith('.')) continue;

      const normLog = path.join(brainDir, id, '.system_generated', 'logs', 'transcript.jsonl');
      const fullLog = path.join(brainDir, id, '.system_generated', 'logs', 'transcript_full.jsonl');
      const logPath = fs.existsSync(normLog) ? normLog : (fs.existsSync(fullLog) ? fullLog : null);
      if (!logPath) continue;

      try {
        const stat = fs.statSync(logPath);
        list.push({ id, mtime: stat.mtimeMs, size: stat.size, logPath });
      } catch (e) {
        continue;
      }
    }
    list.sort((a, b) => b.mtime - a.mtime);
    return list;
  } catch (e) {
    return [];
  }
}

function readConversationTitle(id) {
  if (!id) return '未命名对话';
  try {
    const pbtxtPath = path.join(annotationsDir, id + '.pbtxt');
    if (fs.existsSync(pbtxtPath)) {
      const content = fs.readFileSync(pbtxtPath, 'utf8');
      const m = content.match(/title:"((?:[^"\\]|\\.)*)"/);
      if (m && m[1]) {
        return m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
      }
    }
  } catch (e) {}
  return '会话 ' + id.slice(0, 8);
}

function formatToolLabel(tc) {
  const name = tc.name || 'tool';
  const args = tc.args || {};
  const map = {
    run_command: '运行命令',
    read_file: '读取文件',
    write_file: '写入文件',
    edit_file: '编辑文件',
    search_web: '网页搜索',
    manage_task: '任务管理',
    invoke_subagent: '子代理',
    mcp_gemini_api_gemini_api_docs_gemini_search_docs: '检索文档',
    'mcp_gemini-api_gemini-api-docs_gemini_search_docs': '检索文档',
    'mcp_gemini-api_gemini-api-docs_gemini_get_doc': '读取文档'
  };
  const label = map[name] || name.replace(/^mcp_[^_]+_/, '');
  let detail = '';
  if (args.toolSummary) {
    detail = String(args.toolSummary);
  } else if (args.Path) {
    detail = path.basename(String(args.Path));
  } else if (args.query) {
    detail = String(args.query);
  }
  return { label, detail: detail.replace(/^"+|"+$/g, '').trim().slice(0, 36) };
}

function classifyModel(rawModel) {
  const clean = (rawModel || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (/carbon/i.test(clean)) {
    return { modelKey: 'carbon', modelName: clean || 'Gemini 4 Carbon', modelFamily: 'gemini' };
  }
  if (/neon/i.test(clean)) {
    return { modelKey: 'neon', modelName: clean || 'Gemini 4 Neon', modelFamily: 'gemini' };
  }
  if (/hydrogen/i.test(clean)) {
    return { modelKey: 'hydrogen', modelName: clean || 'Gemini 4 Hydrogen', modelFamily: 'gemini' };
  }
  if (/opus/i.test(clean)) {
    return { modelKey: 'opus', modelName: clean || 'Claude Opus 5.5', modelFamily: 'claude' };
  }
  if (/sonnet|claude/i.test(clean)) {
    return { modelKey: 'sonnet', modelName: clean || 'Claude Sonnet 5.5', modelFamily: 'claude' };
  }
  if (clean) {
    return { modelKey: 'hydrogen', modelName: clean, modelFamily: 'gemini' };
  }
  return { modelKey: 'hydrogen', modelName: 'Gemini 4 Hydrogen', modelFamily: 'gemini' };
}

function downsamplePoints(points, maxPoints) {
  if (points.length <= maxPoints) return points;
  const result = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    result.push(points[Math.round(i * step)]);
  }
  return result;
}

function parseTranscript(item) {
  const cached = parseCache.get(item.logPath);
  if (cached && cached.mtimeMs === item.mtime && cached.size === item.size) {
    return cached.parsed;
  }

  let latestInput = 0;
  let latestCache = 0;
  let latestOutput = 0;
  let compactionCount = 0;
  let userTurns = 0;
  let aiSteps = 0;
  let toolCalls = 0;
  let totalOutputTokens = 0;
  let peakTokens = 0;
  let lastNonZeroTotal = 0;
  let firstTsMs = 0;
  let lastTsMs = 0;
  let activeTurnStartMs = 0;
  let isTurnActive = false;
  let detectedRawModel = '';
  let fallbackTitle = '';
  let currentEpochPoints = [];
  const allPoints = [];
  const compactionEvents = [];
  const usageSamples = [];
  const turnDurations = [];
  const toolLog = [];
  let pendingTools = [];

  try {
    const raw = fs.readFileSync(item.logPath, 'utf8');
    const lines = raw.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const s = JSON.parse(trimmed);
        const step = typeof s.step_index === 'number' ? s.step_index : allPoints.length;
        const tsMs = s.created_at ? Date.parse(s.created_at) : 0;
        if (tsMs > 0) {
          if (!firstTsMs) firstTsMs = tsMs;
          lastTsMs = tsMs;
        }

        if (s.type === 'USER_INPUT') {
          userTurns++;
          isTurnActive = true;
          if (tsMs > 0) activeTurnStartMs = tsMs;
          pendingTools = [];
          if (typeof s.content === 'string') {
            const scIdx = s.content.indexOf('<USER_SETTINGS_CHANGE>');
            if (scIdx !== -1) {
              const scBlock = s.content.slice(scIdx);
              const mm = scBlock.match(/changed setting `Model Selection` from .*? to ([^\r\n]+?)\.(?:\s|$)/i);
              if (mm && mm[1]) {
                detectedRawModel = mm[1].trim();
              }
            }
            if (!fallbackTitle) {
              const cleaned = s.content
                .replace(/<USER_REQUEST>|<\/USER_REQUEST>/g, '')
                .replace(/<ADDITIONAL_METADATA>[\s\S]*/g, '')
                .trim();
              if (cleaned) fallbackTitle = cleaned.split(/\r?\n/)[0].slice(0, 32);
            }
          }
        } else if (s.type === 'PLANNER_RESPONSE') {
          aiSteps++;
          if (Array.isArray(s.tool_calls) && s.tool_calls.length > 0) {
            isTurnActive = true;
            toolCalls += s.tool_calls.length;
            for (const tc of s.tool_calls) {
              const info = formatToolLabel(tc);
              const entry = {
                step,
                label: info.label,
                detail: info.detail,
                status: 'RUN',
                startMs: tsMs,
                durationSec: null,
                createdAt: s.created_at || null
              };
              toolLog.push(entry);
              pendingTools.push(entry);
            }
          } else {
            isTurnActive = false;
            if (activeTurnStartMs > 0 && tsMs >= activeTurnStartMs) {
              const dur = (tsMs - activeTurnStartMs) / 1000;
              if (dur > 0 && dur < 1800) {
                turnDurations.push(dur);
              }
              activeTurnStartMs = 0;
            }
          }
        } else if (s.type === 'GENERIC' && pendingTools.length > 0) {
          const itemTool = pendingTools.shift();
          itemTool.status = s.status === 'ERROR' ? 'ERROR' : 'DONE';
          if (itemTool.startMs > 0 && tsMs >= itemTool.startMs) {
            itemTool.durationSec = Math.round((tsMs - itemTool.startMs) / 100) / 10;
          }
          if (s.created_at) itemTool.createdAt = s.created_at;
        }

        if (typeof s.output_tokens === 'number' && s.output_tokens > 0) {
          totalOutputTokens += s.output_tokens;
        }

        const inp = s.input_tokens || 0;
        const cache = s.cache_read_tokens || 0;
        const out = s.output_tokens || 0;

        if (tsMs > 0 && (s.type === 'USER_INPUT' || inp > 0 || out > 0 || cache > 0)) {
          usageSamples.push({
            tsMs,
            isUser: s.type === 'USER_INPUT',
            net: inp + out,
            cache
          });
        }

        if ((inp > 0 || cache > 0) && s.type !== 'CHECKPOINT') {
          latestInput = inp;
          latestCache = cache;
          latestOutput = out;
          const total = inp + cache;
          lastNonZeroTotal = total;
          if (total > peakTokens) peakTokens = total;
          const pt = { s: step, t: total, cp: false };
          allPoints.push(pt);
          currentEpochPoints.push(pt);
        }

        if (s.type === 'CHECKPOINT' && s.source === 'SYSTEM') {
          isTurnActive = true;
          compactionCount++;
          compactionEvents.push({
            index: compactionCount,
            step,
            prevTokens: lastNonZeroTotal,
            createdAt: s.created_at || null
          });
          allPoints.push({ s: step, t: lastNonZeroTotal, cp: true });
          currentEpochPoints = [];
        }
      } catch (e) {}
    }
  } catch (e) {}

  let avgDeltaPerStep = 0;
  if (currentEpochPoints.length >= 2) {
    const tail = currentEpochPoints.slice(-6);
    const diff = tail[tail.length - 1].t - tail[0].t;
    if (diff > 0) avgDeltaPerStep = Math.round(diff / (tail.length - 1));
  }

  let chartPoints = allPoints;
  if (allPoints.length > 72) {
    const sampled = downsamplePoints(allPoints, 64);
    const cpPts = allPoints.filter(p => p.cp);
    const merged = [...sampled];
    for (const cp of cpPts) {
      if (!merged.some(m => m.s === cp.s && m.cp)) merged.push(cp);
    }
    merged.sort((a, b) => a.s - b.s);
    chartPoints = merged;
  }

  const avgLatencySec =
    turnDurations.length > 0
      ? Math.round((turnDurations.reduce((a, b) => a + b, 0) / turnDurations.length) * 10) / 10
      : null;
  const lastLatencySec =
    turnDurations.length > 0
      ? Math.round(turnDurations[turnDurations.length - 1] * 10) / 10
      : null;

  const modelInfo = classifyModel(detectedRawModel);

  const parsed = {
    fallbackTitle,
    modelKey: modelInfo.modelKey,
    modelName: modelInfo.modelName,
    modelFamily: modelInfo.modelFamily,
    latestInput,
    latestCache,
    latestOutput,
    compactionCount,
    userTurns,
    aiSteps,
    toolCalls,
    totalOutputTokens,
    peakTokens,
    avgDeltaPerStep,
    chartPoints,
    compactionEvents: compactionEvents.slice(-4).reverse(),
    recentTools: toolLog.slice(-6).reverse(),
    avgLatencySec,
    lastLatencySec,
    isTurnActive,
    firstTsMs,
    lastTsMs,
    usageSamples
  };

  parseCache.set(item.logPath, { mtimeMs: item.mtime, size: item.size, parsed });
  return parsed;
}

function getGlobalQuotaStats(list) {
  const now = Date.now();
  const cutoff5h = now - 5 * 3600 * 1000;
  const d = new Date(now);
  const cutoffToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const cutoff7d = now - 7 * 86400 * 1000;

  const agg = {
    h5: { turns: 0, netTokens: 0, sessions: 0 },
    today: { turns: 0, netTokens: 0, sessions: 0 },
    d7: { turns: 0, netTokens: 0, sessions: 0 }
  };

  for (const item of list) {
    // Quick skip files older than 7 days
    if (item.mtime < cutoff7d) continue;
    const parsed = parseTranscript(item);
    let in5h = false;
    let inToday = false;
    let in7d = false;
    for (const u of parsed.usageSamples) {
      if (u.tsMs >= cutoff7d) {
        in7d = true;
        if (u.isUser) agg.d7.turns++;
        agg.d7.netTokens += u.net;
      }
      if (u.tsMs >= cutoffToday) {
        inToday = true;
        if (u.isUser) agg.today.turns++;
        agg.today.netTokens += u.net;
      }
      if (u.tsMs >= cutoff5h) {
        in5h = true;
        if (u.isUser) agg.h5.turns++;
        agg.h5.netTokens += u.net;
      }
    }
    if (in5h) agg.h5.sessions++;
    if (inToday) agg.today.sessions++;
    if (in7d) agg.d7.sessions++;
  }

  return agg;
}

function getConversationData(targetId, overrideLimit) {
  const list = listAllConversations();
  const normOverride = overrideLimit ? overrideLimit.toLowerCase() : '';
  const activeScale = SCALE_CONFIG[normOverride] ? normOverride : '512k';
  const { limit: totalLimit, label: limitLabel } = SCALE_CONFIG[activeScale];

  if (list.length === 0) {
    return {
      id: null,
      title: '等待对话...',
      usedTokens: 0,
      totalLimit,
      limitLabel,
      activeScale,
      modelKey: 'hydrogen',
      modelName: 'Gemini 4 Hydrogen',
      modelFamily: 'gemini',
      pct: 0,
      remainingTokens: totalLimit,
      compactionCount: 0,
      latestInput: 0,
      latestCache: 0,
      latestOutput: 0,
      cacheHitRate: 0,
      userTurns: 0,
      aiSteps: 0,
      toolCalls: 0,
      totalOutputTokens: 0,
      peakTokens: 0,
      avgDeltaPerStep: 0,
      estStepsLeft: null,
      avgLatencySec: null,
      lastLatencySec: null,
      isWorking: false,
      quota: {
        h5: { turns: 0, netTokens: 0, sessions: 0 },
        today: { turns: 0, netTokens: 0, sessions: 0 },
        d7: { turns: 0, netTokens: 0, sessions: 0 }
      },
      recentTools: [],
      chartPoints: [],
      compactionEvents: []
    };
  }

  let item = null;
  if (targetId && targetId !== 'auto') {
    item = list.find(x => x.id === targetId);
  }
  if (!item) {
    item = list[0];
  }

  const stats = parseTranscript(item);
  const quota = getGlobalQuotaStats(list);
  const titleFromAnn = readConversationTitle(item.id);
  const title =
    titleFromAnn.startsWith('会话 ') && stats.fallbackTitle
      ? stats.fallbackTitle
      : titleFromAnn;

  const usedTokens = stats.latestInput + stats.latestCache;
  const pct = Math.min(100, Math.round((usedTokens / totalLimit) * 1000) / 10);
  const remainingTokens = Math.max(0, totalLimit - usedTokens);
  const cacheHitRate = usedTokens > 0 ? Math.round((stats.latestCache / usedTokens) * 1000) / 10 : 0;
  const estStepsLeft =
    stats.avgDeltaPerStep > 0 && remainingTokens > 0
      ? Math.max(1, Math.floor(remainingTokens / stats.avgDeltaPerStep))
      : null;
  const isWorking = stats.isTurnActive && stats.lastTsMs > 0 && (Date.now() - stats.lastTsMs) < 600000;

  return {
    id: item.id,
    title,
    usedTokens,
    totalLimit,
    limitLabel,
    activeScale,
    modelKey: stats.modelKey,
    modelName: stats.modelName,
    modelFamily: stats.modelFamily,
    pct,
    remainingTokens,
    compactionCount: stats.compactionCount,
    latestInput: stats.latestInput,
    latestCache: stats.latestCache,
    latestOutput: stats.latestOutput,
    cacheHitRate,
    userTurns: stats.userTurns,
    aiSteps: stats.aiSteps,
    toolCalls: stats.toolCalls,
    totalOutputTokens: stats.totalOutputTokens,
    peakTokens: stats.peakTokens,
    avgDeltaPerStep: stats.avgDeltaPerStep,
    estStepsLeft,
    avgLatencySec: stats.avgLatencySec,
    lastLatencySec: stats.lastLatencySec,
    isWorking,
    quota,
    recentTools: stats.recentTools,
    chartPoints: stats.chartPoints,
    compactionEvents: stats.compactionEvents
  };
}

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  if (pathname === '/api/context') {
    const convId = parsedUrl.query.conversationId;
    const limit = parsedUrl.query.limit;
    const data = getConversationData(convId === 'auto' ? null : convId, limit);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });
    return res.end(JSON.stringify(data));
  }

  if (pathname === '/' || pathname === '/index.html') {
    try {
      const html = fs.readFileSync(htmlPath, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache'
      });
      return res.end(html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('Failed to load index.html');
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not Found');
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[context-viewer-sidecar] Listening on http://127.0.0.1:${server.address().port}`);
});
