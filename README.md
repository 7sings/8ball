# 中八台球 Web 版

一个基于 Canvas 2D 的中式八球 MVP，支持：

- 本地双人轮流对战
- 单人自由练习
- 昵称 + 六位房间码的 WebSocket 联网对战
- 房间链接自动携带 `roomCode`，支持浏览器原生分享和复制邀请链接
- 中八核心判罚：分组、错误首碰、无碰库/落袋、白球落袋、自由球、黑八胜负
- 分级击球、碰球、碰库和落袋音效，可在游戏底栏开关
- 瞄准、力度和母球击点分离：台面拖动只调角度，大尺寸弹窗精确选择母球击点，下拉力度条并松手击球
- 支持角度微调、高低杆、左右塞，以及首碰落点和目标球走向预览
- 滑动到滚动的角速度模型，侧旋会影响碰库角度与球间切向碰撞
- 游戏态统一使用左侧信息、中间球桌、右侧击球区的横屏三栏布局
- 手机锁定竖屏时通过 CSS 旋转整个游戏界面，并适配旋转后的触摸坐标
- 进入游戏时尝试开启浏览器全屏并锁定横屏，不支持时自动使用 CSS 横屏兜底
- 鼠标和触屏操作，自适应手机与桌面浏览器

## 本地运行

```bash
npm install
npm run dev
```

访问 `http://localhost:8787`。该命令会先构建 Vite 前端，再启动本地 Cloudflare Worker、Durable Objects 和静态资源服务。

仅调试前端样式、无需联网房间时，可使用 Vite HMR：

```bash
npm run dev:web
```

完整验证：

```bash
npm run check
npm run build
npm run smoke:cloudflare -- http://127.0.0.1:8787
```

烟测命令需要在另一个终端保持 `npm run dev` 运行，会验证建房、双人加入、错误回合拒绝、合法击球广播和最终快照同步。

## Cloudflare 部署

当前分支使用以下 Cloudflare 架构：

- Worker Static Assets 托管 Vite 构建产物。
- `POST /api/rooms` 创建六位房间码。
- `/ws/{roomCode}` 建立 WebSocket。
- 每个房间映射到独立的 SQLite-backed Durable Object。
- WebSocket Hibernation 保持空闲连接，同时避免空闲期间持续占用计算时长。
- 房间无连接六小时后自动清理状态。

首次部署：

```bash
npx wrangler login
npm run deploy
```

`wrangler.jsonc` 已包含 Worker Assets、Durable Object binding 和 SQLite migration。部署完成后可直接使用 `workers.dev` 域名，也可在 Cloudflare Dashboard 为 Worker 绑定自定义域名。

分支约定：

- `main`：Render/Node 版本。
- `deploy/cloudflare`：Cloudflare Worker + Durable Objects 版本。

详细步骤见 [CLOUDFLARE.md](./CLOUDFLARE.md)。

## 操作

拖动台面任意位置只调整击球方向，松手后角度保持锁定；可使用左侧的左右按钮进行 0.35° 微调。点击左侧“母球击点”打开大尺寸选择器，拖动红点控制高杆、低杆、左塞和右塞。按住右侧力度条向下拉蓄力，松手立即击球。蓝色虚线与幽灵球表示白球首碰位置，黄色虚线会延伸到目标球预计触碰的库边或袋口。犯规出现自由球时，直接点击台面合法位置放置白球。

## 规则说明

这是以游戏体验为目标的核心中八规则实现。开球黑八会被重置到点位；无需指定黑八袋口。更细的赛事规则差异（例如开球线后自由球、贴库球声明、同时触球裁定）尚未纳入首版。

## 第三方资源

基础碰撞实现参考了 MIT 许可的 [Classic-Pool-Game](https://github.com/henshmi/Classic-Pool-Game) 及其 TypeScript 重制版 [Classic-8-Ball-Pool](https://github.com/henshmi/Classic-8-Ball-Pool)。角速度、滑滚转换和旋转碰库的设计概念参考了 GPL-3.0 项目 [tailuge/billiards](https://github.com/tailuge/billiards)，本项目未复制其源代码。击球、球碰撞、碰库与落袋声音来自 Classic-Pool-Game。完整版权声明见 `THIRD_PARTY_NOTICES.md`。
