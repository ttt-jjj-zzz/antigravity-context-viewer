const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const url = require('url');

const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
const port = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0) || 38290;
const htmlPath = path.join(__dirname, 'index.html');

const SCALE_CONFIG = {
  '512k': { limit: 512000, label: '512k' },
  '1024k': { limit: 1024000, label: '1024k' }
};

// In-memory parse cache keyed by logPath -> { mtimeMs, size, parsed }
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

function downsamplePoints(points, maxPoints) {
  if (points.length <= maxPoints) return points;
  const result = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round(i * step);
    result.push(points[idx]);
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
  let currentEpochPoints = [];
  const allPoints = [];
  const compactionEvents = [];

  try {
    const raw = fs.readFileSync(item.logPath, 'utf8');
    const lines = raw.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const s = JSON.parse(trimmed);
        const step = typeof s.step_index === 'number' ? s.step_index : allPoints.length;

        if (s.type === 'USER_INPUT') {
          userTurns++;
        } else if (s.type === 'PLANNER_RESPONSE') {
          aiSteps++;
        }

        if (Array.isArray(s.tool_calls)) {
          toolCalls += s.tool_calls.length;
        }

        if (typeof s.output_tokens === 'number' && s.output_tokens > 0) {
          totalOutputTokens += s.output_tokens;
        }

        const hasUsage = Boolean(s.input_tokens || s.cache_read_tokens);
        if (hasUsage && s.type !== 'CHECKPOINT') {
          latestInput = s.input_tokens || 0;
          latestCache = s.cache_read_tokens || 0;
          latestOutput = s.output_tokens || 0;
          const total = latestInput + latestCache;
          lastNonZeroTotal = total;
          if (total > peakTokens) peakTokens = total;
          const pt = { s: step, t: total, cp: false };
          allPoints.push(pt);
          currentEpochPoints.push(pt);
        }

        if (s.type === 'CHECKPOINT' && s.source === 'SYSTEM') {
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

  // Estimate average token growth per AI turn from recent steps in current epoch
  let avgDeltaPerStep = 0;
  if (currentEpochPoints.length >= 2) {
    const tail = currentEpochPoints.slice(-6);
    const diff = tail[tail.length - 1].t - tail[0].t;
    if (diff > 0) {
      avgDeltaPerStep = Math.round(diff / (tail.length - 1));
    }
  }

  // Keep checkpoint points guaranteed when downsampling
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

  const parsed = {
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
    compactionEvents: compactionEvents.slice(-5).reverse()
  };

  parseCache.set(item.logPath, { mtimeMs: item.mtime, size: item.size, parsed });
  return parsed;
}

function getConversationData(targetId, overrideLimit) {
  const list = listAllConversations();
  const normOverride = overrideLimit ? overrideLimit.toLowerCase() : '';
  const activeScale = SCALE_CONFIG[normOverride] ? normOverride : '512k';
  const { limit: totalLimit, label: limitLabel } = SCALE_CONFIG[activeScale];

  if (list.length === 0) {
    return {
      id: null,
      usedTokens: 0,
      totalLimit,
      limitLabel,
      activeScale,
      modelName: 'Gemini',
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
  const usedTokens = stats.latestInput + stats.latestCache;
  const pct = Math.min(100, Math.round((usedTokens / totalLimit) * 1000) / 10);
  const remainingTokens = Math.max(0, totalLimit - usedTokens);
  const cacheHitRate = usedTokens > 0 ? Math.round((stats.latestCache / usedTokens) * 1000) / 10 : 0;
  const estStepsLeft =
    stats.avgDeltaPerStep > 0 && remainingTokens > 0
      ? Math.max(1, Math.floor(remainingTokens / stats.avgDeltaPerStep))
      : null;

  return {
    id: item.id,
    usedTokens,
    totalLimit,
    limitLabel,
    activeScale,
    modelName: 'Gemini',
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
