# 中八台球 Web 版

一个基于 Canvas 2D 的中式八球 MVP，支持：

- 本地双人轮流对战
- 单人自由练习
- 昵称 + 六位房间码的 WebSocket 联网对战
- 中八核心判罚：分组、错误首碰、无碰库/落袋、白球落袋、自由球、黑八胜负
- 分级击球、碰球、碰库和落袋音效，可在游戏底栏开关
- 首碰落点、目标球走向和实时力度预览，降低瞄准试错成本
- 手机竖屏保持大球桌；桌面横屏自动切换为横向比赛视角
- 鼠标和触屏操作，自适应手机与桌面浏览器

## 本地运行

```bash
npm install
npm run dev
```

访问 `http://localhost:8088`。生产构建验证：

开发命令启用了 Vite HMR：修改 `src/` 下的前端代码会在浏览器中热更新；修改 `server.mjs` 时 Node watch 会自动重启服务。服务端重启会清空当前内存房间，需要重新创建房间。

```bash
npm run check
npm run build
npm start
```

## Render 部署

仓库根目录已提供 `render.yaml`。在 Render 使用 Blueprint 创建服务即可；也可手动创建 Node Web Service：

- Build Command: `npm ci --include=dev && npm run build`
- Start Command: `npm start`
- Health Check Path: `/healthz`

服务端口优先级为 `PORT > APP_PORT > 8088`。Render 会自动注入 `PORT`；本地需要其他端口时可运行：

```bash
APP_PORT=9000 npm run dev
```

前端静态文件和 WebSocket 房间共用一个 Node 进程，适合免费实例。房间状态仅保存在内存中，因此免费实例休眠、重启或重新部署后，现有房间会失效。当前版本没有账户、数据库与断线续局功能。

## 操作

按住台面并朝目标方向拖动，松开击球；拖动距离决定力度。蓝色虚线与幽灵球表示白球首碰位置，黄色虚线表示目标球预计走向。移回白球附近可取消本次击球。犯规出现自由球时，直接点击台面合法位置放置白球。

## 规则说明

这是以游戏体验为目标的核心中八规则实现。开球黑八会被重置到点位；无需指定黑八袋口。更细的赛事规则差异（例如开球线后自由球、贴库球声明、同时触球裁定）尚未纳入首版。

## 第三方资源

物理实现参考了 MIT 许可的 [Classic-Pool-Game](https://github.com/henshmi/Classic-Pool-Game) 及其 TypeScript 重制版 [Classic-8-Ball-Pool](https://github.com/henshmi/Classic-8-Ball-Pool)。击球、球碰撞、碰库与落袋声音来自 Classic-Pool-Game。完整版权声明见 `THIRD_PARTY_NOTICES.md`。
