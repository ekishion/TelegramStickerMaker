# DIE-CUT — Telegram Sticker Atelier

浏览器端贴纸铸造台：在本地把图片、GIF 与视频压成符合 Telegram 规范的贴纸，并通过 Bot 批量发布到个人贴纸包。

前端使用 **React 19 + Vite + TypeScript**，后端使用 **Go** 编写的 Vercel Serverless Functions。核心转码（Canvas、MediaRecorder、ffmpeg.wasm）全部在浏览器里完成，服务端只做无状态的 Telegram Bot API 代理。

界面采用 Linear / Vercel 风格的极简工具设计：纯白底 + Google Blue 强调色、1px 细线分隔、紧凑排版与等宽数据标签、Inter + Noto Sans SC + JetBrains Mono 字体，仅使用 Lucide 图标且不含表情符号，深浅色随系统自动切换。页面分为落地页与独立工作台（`#/app`，可用 `#/app?tab=static|video|transmit|archive` 直接进入对应工位），移动端使用底部标签栏与安全区适配。

操作性：支持 `Ctrl/⌘+V` 任意位置粘贴图片、全局拖拽添加、`1–4` 切换工位、`Ctrl/⌘+Enter` 转换全部或上传、`?` 打开快捷键面板；档案支持搜索、排序、批量选择与重命名；Bot 传输支持可选的「记住 Token」与一键复制贴纸包链接；全局 Toast 与骨架屏反馈。

> 旧版 Nuxt 实现归档在 `archive/v1` 分支。

---

## 功能

- **静态贴纸**：PNG / JPG / WEBP → 等比缩放至长边 512px，导出 PNG 与 WebP（体积 ≤ 512KB）；合规的 WebP 直接复用原文件，不二次编码。
- **动态贴纸**：GIF / MP4 / WEBM → VP9 编码的 WebM（≤ 3 秒、≤ 256KB）；合规的 WebM 直接复用；GIF 通过 ffmpeg.wasm 转换，视频通过 MediaRecorder + Canvas 编码并修复容器。
- **本地档案**：转换结果写入浏览器 IndexedDB（`diecut-sticker-cache`，上限 180 项 / 40MB），支持筛选、下载与删除。
- **Bot 上传**：验证 Bot Token 后批量上传；自动创建新贴纸包或追加到已有贴纸包；前端按体积分批发送（每批 ≤ 3MB）以适配 Vercel 请求体上限；支持失败项重试。
- **界面**：Landing + 独立工作台（hash 路由 `#/app`）；纯白极简 + Google Blue 设计体系，自动跟随系统深浅色；Lucide 图标、无表情符号；支持 `prefers-reduced-motion`。

---

## 规格

| 项 | 限制 | 位置 |
| :--- | :--- | :--- |
| 单文件素材上限 | 50 MB | `pkg/config/config.go` |
| 静态贴纸体积 | ≤ 512 KB | `src/lib/stickerRules.ts` |
| 视频贴纸体积 | ≤ 256 KB | `src/lib/stickerRules.ts` |
| 贴纸尺寸 | 长边 512px，另一边 ≤ 512px | `src/lib/stickerRules.ts` |
| 视频时长 | ≤ 3 秒 | `src/lib/stickerRules.ts` |
| 单次上传批大小 | ≤ 3 MB / 40 个（前端分批） | `src/lib/api.ts` |
| 服务端请求体上限 | 4 MB | `pkg/config/config.go` |

---

## 目录结构

```
api/                    Vercel Go file-based functions（每个文件导出一个 http.HandlerFunc）
  config.go             GET  /api/config
  validate.go           POST /api/validate
  upload.go             POST /api/upload
pkg/
  config/               共享限制常量（shared packages 放在 pkg/：Vercel Go builder 以 handler/api 合成包编译 api/，不能导入 Go 的 internal 包）
  handlers/             端点业务逻辑（可本地复用）
  httpjson/             JSON 响应与错误信封
  telegram/             Telegram Bot API 客户端、重试与批量上传编排
src/
  components/           页面与工作台组件（React）
  lib/                  stickerRules、stickerConverter、stickerStore、api、emoji 等
  hooks/                useMagnetic、useRevealObserver、useStickerUrls
  styles/               tokens / base / landing / studio
tests/                  Vitest 单元测试
tools/devserver/        本地 Go API 开发服务器（不会被 Vercel 当作框架入口）
```

---

## 本地开发

要求 Node.js `>= 22.19.0` 与 Go `>= 1.24`。

```bash
npm install            # 安装依赖并复制 ffmpeg.wasm 资源到 public/vendor/ffmpeg

# 终端 A：启动 Go API（默认 :8787）
npm run dev:api

# 终端 B：启动 Vite（/api 代理到 :8787）
npm run dev
```

也可以直接使用 Vercel CLI（`vercel dev`）运行完整环境。

校验命令：

```bash
npm run typecheck      # tsc --noEmit
npm test               # Vitest
npm run build          # 生产构建（dist）
go vet ./...
go test ./...
```

---

## 部署

仓库配置了 `vercel.json`：`framework: vite`，输出目录 `dist`，`api/*.go` 会被 Vercel 自动识别为 Go Serverless Functions。无需任何环境变量。

生产域名使用 `t.eki.ink`；`npm run build` 后也可用 `npx vercel deploy --prebuilt` 部署。

---

## 安全说明

- Bot Token 只由浏览器经 HTTPS 发送给本代理并转发给 `api.telegram.org`；服务端不持久化，前端也不写入 localStorage。
- Bot Token 在进入 URL 前会按 `^\d{5,12}:[A-Za-z0-9_-]{30,50}$` 校验，避免 SSRF / 请求重定向。
- 上传接口校验文件数量、类型、体积；浏览器端转码失败时通过本地错误码展示。

---

## License

MIT
