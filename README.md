# Antigravity Context Viewer (会话上下文监控扩展)

> 🛰️ 一款专为 Google Antigravity 2.0 桌面客户端打造的实时会话上下文与 Token 用量监控扩展。纯本地只读运行，零网络依赖，绝对不影响地区限制。

English | [简体中文](#简体中文)

---

## 简体中文

### 🌟 痛点与背景
在日常使用 Antigravity 进行长对话或复杂开发时，客户端默认没有直接显示“当前会话消耗了多少上下文 Token / 占模型窗口的百分比”。用户常常不知道当前上下文是否即将耗尽，或者何时该使用 `/compact` 压缩。

更关键的是：在 Gemini 4 系列中，虽然模型原生容量为 **1024k（1M）**，但 **Antigravity 桌面客户端实测会在约 512k 处自动触发上下文压缩（Compaction）**。

**Antigravity Context Viewer** 完美解决了这些痛点：
* **实时常驻**：直接集成在 Antigravity 2.0 右侧边栏（`Extensions >` 菜单），采用 Google 四色极光 Bento 仪表盘铺满整块侧栏，左边聊天、右边实时刷新。
* **极简双尺度切换**：
  - **`512k`（默认压缩线）**：精准对应 Antigravity 客户端对 Gemini 4 触发自动压缩的阈值；
  - **`1024k`（原生总上限）**：查看模型完整的 1024k 物理容量占比。
* **全链路遥测面板**：
  - **512K 物理晃动液位瓶（Shallow-Water Vial）**：60fps 实时水波晃动、气泡上浮与 `512k` 警戒线；
  - **像素风反重力小宠物（Pixel Agy）**：复古像素风桌宠，在面板内自由巡逻、失重悬浮、眨眼跳跃，点击可互动冒泡，状态随上下文百分比和工作状态联动；
  - **近期用量与额度统计**：自动汇总近 5 小时、今日、近 7 天跨所有本地对话的净消耗 Tokens、轮次与会话数；
  - **当前对话标题 & 响应耗时统计**：读取当前会话真实标题，统计平均响应与上轮耗时；
  - **工具调用实时流**：实时显示最近执行的命令、读写文件、检索等工具调用及耗时；
  - **上下文增长轨迹曲线 & 压缩记录时间线**：SVG 面积折线图实时绘制 Token 走势，标出 `512k` 压缩线与每次压缩节点。
* **100% 本地安全**：仅只读读取本地已生成的日志文件，**不发任何外部网络请求、不修改任何系统代理或环境变量**，彻底杜绝地区限制（Region Not Supported）风险。

---

### 📸 功能预览

```
┌──────────────────────────────────────────────┐
│  ✦ Gemini ●                   [ 512k | 1024k ] │
├──────────────────────────────────────────────┤
│  216.9k / 512k                       (42.4%) │
│  [████████████████░░░░░░░░░░░░░░░░░░░░░░░░░] │
│  [ 已用 216,969 ]  [ 剩余 295,031 ]          │
│  [ 缓存命中 85% ]  [ 自动压缩 1 次 ]         │
├──────────────────────────────────────────────┤
│  📈 上下文增长轨迹            速率 +2.8k/步   │
│  ╭──────────────────────────╮                │
│  │    ╱╲       ╱            │                │
│  │  ╱   ╲____╱              │ (含512k红线)   │
│  ╰──────────────────────────╯                │
├──────────────────────────────────────────────┤
│  📊 本轮构成与会话统计            23 轮对话   │
│  [████████████缓存████████|██输入██|█输出]    │
│  AI 步数 270    工具调用 258    累计输出 84k │
├──────────────────────────────────────────────┤
│  🕒 压缩记录与状态建议                        │
│  #1 Step 312 · 压缩前 255.5k     11-11 20:57 │
│  ℹ 已经历 1 次压缩，当前上下文状态良好       │
└──────────────────────────────────────────────┘
```

---

### 🚀 一键安装

#### 方式一：Windows 用户（最简单）
1. 下载或克隆本项目。
2. 双击运行目录下的 **`install.bat`**。
3. 重启 Antigravity 客户端即可！

#### 方式二：手动安装
将本项目文件夹放到 `~/.gemini/config/plugins/context-viewer`，并在 `~/.gemini/config/config.json` 的 `sidecars` 字段中添加对应配置即可。

---

### 💡 如何在 Antigravity 中打开

1. 打开 Antigravity 任意对话。
2. 点击右上角菜单：**`Extensions > 会话上下文查看器`**。
3. 或者在聊天中直接使用药丸链接：
   ```markdown
   [打开上下文查看器](sidecar://context-viewer/viewer/)
   ```
4. 它会常驻在右侧面板，每 1.5 秒自动同步最新的上下文占用。

---

## English

### 🌟 Overview
Antigravity Context Viewer is a lightweight sidecar extension designed specifically for the **Google Antigravity 2.0** desktop app. It displays real-time token consumption, compaction count, and a visual progress bar.

### ✨ Key Features
- **Dual Context Scales (`512k` / `1024k`)**: Defaults to the `512k` client auto-compaction threshold for Gemini 4 models, with one-click toggle to `1024k` native capacity.
- **512K Shallow-Water Vial & Pixel Mascot**: Physics-driven sloshing liquid context gauge paired with an interactive retro pixel mascot (`Pixel Agy`) that patrols, hovers, hops, and reacts to your context usage.
- **Full-Height Google Aurora Bento Dashboard**: Includes conversation title & response latency stats, 5h / Today / 7d local quota tracking, live SVG token trajectory chart, recent tool call timeline, and compaction history.
- **Compaction Count & Memory Health**: Tracks how many times the conversation has been compacted since inception, advising when it's best to wrap up tasks or spawn a fresh conversation.
- **Sidecar Integration**: Runs natively in Antigravity's Auxiliary Pane via the `Extensions >` menu.
- **Dynamic Multi-Session Tracking**: Automatically switches context stats as you navigate between conversations.
- **Strictly Local & Zero Network Overhead**: Reads local disk logs (`~/.gemini/antigravity/brain/`) only. Zero external requests, zero proxy interference — completely immune to geo-restrictions.

---

## 📄 License
[MIT License](LICENSE)
