# Cupertino iOS — CF-Server-Monitor iPhone 风格第三方主题

专为 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor/) 打造的 **iPhone / iOS 18 (Human Interface Guidelines)** 风格监控主题。严格遵守 CF-Server-Monitor 第三方主题 API 与 D1 额度零浪费铁律。

## 视觉与功能亮点

- **iPhone 灵动岛 (Dynamic Island)**：顶部悬浮实时胶囊，收起态展示实时波形、在线比与总下行速率；点击平滑展开 iOS Live Activity 卡片查看全局速率、累计流量与本地资产估算。
- **三种原生 iOS 视图**：
  - **小组件 (`widget`)**：iOS 18 桌面毛玻璃圆角小组件，支持切换 **Apple Watch 三环同心健身圆环** 与 **iOS 电池液态进度条**。
  - **磁贴 (`compact`)**：高密度控制中心磁贴网格，适合多节点总览。
  - **设置列表 (`list`)**：复刻 iPhone「设置」App 圆角内嵌分组列表（Inset Grouped List）。
- **iOS 18 控制中心 (`Control Center`)**：一键切换自动/浅色/深色外观、中英文、6 款 iPhone 原厂强调色（经典蓝、翡翠绿、深空靛蓝、星光橙、樱桃粉、原色钛金属）及卡片模块开关，并通过 `POST /api/theme_options` 持久化到服务端。
- **Apple Health / Stocks 风格交互图表**：详情页支持触摸/鼠标十字准星滑动读数、三态延迟/丢包精确表达（`false` 隐藏、`null` 超时断点并保留图例、`0` 正常绘制）、磁盘 I/O 与 GPU 按需展示。
- **D1 额度零浪费保障**：
  - `/api/config` 与 `/api/servers` 全生命周期仅首次查一次，严禁任何 `setInterval` 轮询 REST。
  - WebSocket `batchUpdate` 内存增量缓冲，首页最高每秒批量渲染 1 次，`tabular-nums` 等宽数字防抖动。
  - 页面切后台（`visibilitychange`）立即断开 WS 止损，切回前台自动补一次 REST 再恢复实时连接。

## 本地开发与构建

```bash
npm install
npm run dev
# 构建纯静态产物（仅生成 dist/index.html 与 dist/assets/）
npm run build
```

## 部署方式

### 方式一：通过 CF-Server-Monitor 后台主题商店 / 主题仓库使用

1. 将本仓库推送到 GitHub。
2. 在仓库 **Settings → Actions → General → Workflow permissions** 中开启 **Read and write permissions**（`contents: write`）。
3. 推送 `main`/`master` 分支后，GitHub Actions 会自动构建并将 `index.html` + `assets/` 追加提交到 `dist` 分支（保留源码提交说明与完整构建历史）。
4. 在 CF-Server-Monitor 后台外观设置中指向 `https://github.com/<你的用户名>/<仓库名>/tree/<dist分支commit>`（或提交至 `CFSM-Theme-Store`）。

### 方式二：GitHub Pages 纯静态跨域托管

1. 在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中按需添加 Secrets（**请勿将 Worker 地址直接硬编码进代码文件**）：
   - `API_BASE`：后端 Worker 地址，多个用英文逗号分隔，例如 `https://status.example.com`
   - `TITLE`：（选填）静态页面标题
   - `BACKGROUND_IMAGE`：（选填）静态页面背景图 URL
   - `CSP_API`：（选填）追加到 `connect-src` 的域名
   - `CSP_STATIC`：（选填）追加到静态资源的域名
2. 在仓库 **Settings → Pages** 中将托管源（Source）选择为 **`dist` 分支 `/ (root)`**，并确认 Actions 具备 **Read and write permissions**（`contents: write`）。
3. **跨域必配提醒**：若前端域名与 Worker 不同源，必须在**每一个**源站 Cloudflare Worker 的环境变量中添加 `CORS_ALLOWED_ORIGINS`（只写纯 origin，多个用英文逗号分隔，不带路径、参数或结尾 `/`）：
   ```text
   https://localhost:5173,https://<你的github用户名>.github.io
   ```
