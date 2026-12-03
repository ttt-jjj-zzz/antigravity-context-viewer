# Antigravity Context Viewer (会话上下文与全链路遥测面板)

> 🛰️ 一款专为 **Google Antigravity 2.0** 桌面客户端打造的实时会话上下文、物理液位瓶、像素小宠物与全链路遥测扩展。100% 纯本地只读运行，零网络依赖、零客户端注入、绝对不影响地区限制。

English | [简体中文](#简体中文)

---

## 简体中文

### 📸 双品牌实机效果预览（随当前模型自动切换）

| Google · Gemini 极光主题 | Anthropic · Claude 暖羊皮纸主题 |
| :---: | :---: |
| <img src="assets/preview.png" width="340" alt="Gemini 主题实机效果" /> | <img src="assets/preview-claude.png" width="340" alt="Claude 主题实机效果" /> |

### 👾 5 款模型专属像素宠物（自动识别切换）

插件会自动识别当前会话正在使用的精确模型，左上角徽章与像素宠物会同步切换变身（模型越强，宠物形态越精美）：

<p align="center">
  <img src="assets/pets-preview.png" width="720" alt="5 款模型专属像素宠物预览" />
</p>

| 识别模型 | 专属像素宠物 | 视觉特色 |
| :--- | :--- | :--- |
| **Gemini 4 Hydrogen** | 蓝紫小星灵（Lv.1） | 14×14 轻快基础形态 + 浮空黄星 |
| **Gemini 4 Neon** | 幻彩极光星兔（Lv.2） | 16×16 极光紫身体 + 樱花粉/天青双色耳尖 + 流动星光粒子 |
| **Gemini 4 Carbon** | 白金天使星灵（Lv.3 旗舰） | 18×18 纯白蓝钻天使晶翼 + 黄金星环 + 常驻星尘光环 |
| **Claude Sonnet 5.5** | 官方经典 Clawd | 16×16 还原 Claude 官方暖珊瑚橙方块小怪 |
| **Claude Opus 5.5** | 黄金王冠 Clawd（旗舰） | 18×18 官方 Clawd 加冕镶红宝石黄金王冠 + 尊贵金辉 |

---

### 🌟 痛点与背景
在日常使用 Antigravity 进行长对话或复杂开发时，客户端默认没有直接显示当前会话消耗了多少上下文 Token、距离自动压缩还有多远，以及近期本地累计用量情况。

以 **Gemini 4 Hydrogen** 为例：虽然模型原生支持 **1024k（1M）** 上下文，但 **Antigravity 桌面客户端实测会在约 512k 处自动触发上下文压缩（Compaction）**。一旦频繁压缩（通常超过 2~3 次），早期细节会逐渐失真。

**Antigravity Context Viewer** 通过官方原生的 Sidecar 面板完美解决了这些痛点：

* **🎨 双品牌自适应 UI 主题（Google Aurora ⇄ Claude Editorial）**：
  * 使用 **Gemini** 系列时：自动呈现 **Google 四色极光 Bento 主题**（浅蓝瓷白画布、四色极光顶条、蓝紫绿液位瓶与折线图）；
  * 使用 **Claude** 系列时：自动切换为 **Anthropic / Claude 官方暖羊皮纸与赤陶橙风格**（暖米白 `#F5F2EB` / 暖炭黑 `#1E1D1B` 画布、赤陶橙渐变顶条与激活胶囊、衬线大号数字、赤陶琥珀液位瓶、鼠尾草绿与蜂蜜金磁贴）。
* **⚖️ 极简双尺度切换（`512k` / `1024k`）**：
  * **`512k`（默认压缩线）**：精准对应 Antigravity 客户端对 Gemini 4 触发自动压缩的阈值；
  * **`1024k`（原生总上限）**：查看模型完整的 1024k 物理容量占比（液位瓶与折线图内同步标出 `512k` 红色警戒线）。
* **🧪 512K 物理晃动玻璃液位瓶（Shallow-Water Vial）**：
  * 60fps 实时双层水波晃动与气泡上浮物理模拟；
  * 液面随用量平滑升降，色系从极光蓝紫绿渐变到警示琥珀与赤红；鼠标划过或点击瓶身时水面还会实时晃动。
* **👾 5 款模型自动识别 & 专属互动像素宠物**：
  * 自动检测当前对话实际使用的模型（**Gemini 4 Hydrogen / Neon / Carbon** 与 **Claude Sonnet 5.5 / Opus 5.5**），实时更新左上角模型标识，并自动切换对应的专属像素小宠物（切模型时还会绽放变身星光粒子）；
  * **智能工作同步**：当你发消息或 AI 正在思考/调用工具干活时，它会自动**慢步巡逻**；AI 一旦回复完成，它会**立刻原地停下**；
  * **点击互动**：在它停下时点击它，会触发**起跳 + 专属星光粒子 + 实时数据气泡**，落地后慢步散步 **3 秒**再自动停下。
* **📊 全链路遥测与统计**：
  * **四色 Bento 磁贴**：实时展示`已用上下文`（含会话峰值）、`剩余额度`（含按近期增速估算的剩余可运行步数）、`缓存命中率`、`自动压缩次数`；
  * **当前对话标题 & 响应耗时**：自动读取当前会话标题，并统计`平均响应耗时`与`上轮耗时`；
  * **近期用量与额度统计**：本地扫描汇总 **近 5 小时 / 今日累计 / 近 7 天** 跨所有对话的净消耗 Tokens、轮次与活跃会话数；
  * **上下文增长轨迹曲线**：SVG 面积折线图实时绘制整场对话 Token 走势、增速（`+X.Xk/步`）、`512k` 红线与每次压缩节点；
  * **工具调用实时流 & 压缩时间线**：实时列出最近 5 次工具调用状态、详情与耗时，并记录历次自动压缩的时间与压缩前峰值。
* **🔒 100% 本地安全**：只读解析本地 `~/.gemini/antigravity/` 下的对话日志与标题文件，**不注入客户端进程、不发任何外部网络请求、不修改任何系统代理或环境变量**，彻底杜绝地区限制与封号风险。

---

### 🚀 一键安装

#### 方式一：Windows 用户（最简单）
1. 下载或克隆本仓库：
   ```bash
   git clone https://github.com/ttt-jjj-zzz/antigravity-context-viewer.git
   ```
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
4. 它会常驻在右侧面板，每 `1` 秒自动同步最新的上下文占用与遥测数据。

---

## English

### 🌟 Overview
**Antigravity Context Viewer** is a zero-injection, strictly local Sidecar dashboard extension for the **Google Antigravity 2.0** desktop app. Inspired by Material Design 3 and Google's signature four-color aurora aesthetic, it transforms the right-hand auxiliary pane into a full-height real-time telemetry cockpit.

### ✨ Key Features
- **Dual Context Scales (`512k` / `1024k`)**: Defaults to the `512k` client auto-compaction threshold observed on Gemini 4 models, with a one-click toggle to `1024k` native capacity (with a `512k` reference meniscus/line).
- **512K Shallow-Water Vial**: Real-time 60fps sloshing liquid glass gauge with rising bubbles and mouse-reactive wave physics.
- **Dual-Brand Adaptive UI (Google Aurora ⇄ Claude Editorial)**: Automatically adapts the entire dashboard theme to match the active model family — Google's four-color aurora aesthetic for Gemini models, and Anthropic's signature warm parchment/charcoal & terracotta serif aesthetic for Claude models.
- **5-Model Auto-Detection & Exclusive Pixel Mascots**: Automatically detects the exact active model (`Gemini 4 Hydrogen / Neon / Carbon`, `Claude Sonnet 5.5 / Opus 5.5`), updates the top badge, and switches to its dedicated pixel mascot (featuring 3-tier Gemini evolution and official/crowned Claude Clawd). Walks slowly while the agent is working, stops immediately once finished, and jumps + strolls for 3s when clicked.
- **Rich Local Telemetry**:
  - **Conversation Title & Latency**: Displays the real session title alongside average and last-turn response times.
  - **5h / Today / 7d Quota Tracking**: Aggregates net tokens, user turns, and active sessions locally across all conversations.
  - **Live Trajectory Sparkline & Tool Timeline**: Plots token growth with compaction markers and lists recent tool calls with execution status and duration.
- **Strictly Local & Zero Network Overhead**: Reads local disk logs (`~/.gemini/antigravity/brain/`) and annotations only. No CDP injection, no external requests, no proxy tampering — completely safe and immune to geo-restrictions.

### 🚀 Quick Start
Run `install.bat` on Windows (or `install.ps1`), restart Antigravity, and open **`Extensions > 会话上下文查看器`**.

---

## 📄 License
[MIT License](LICENSE)
