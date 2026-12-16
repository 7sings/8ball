# Cloudflare 部署说明

## 架构

```text
Browser
  ├─ HTML / JS / CSS / sounds ── Worker Static Assets
  ├─ POST /api/rooms ─────────── Worker
  └─ WebSocket /ws/{code} ───── Worker Router
                                   └─ PoolRoom Durable Object
                                      ├─ 两名玩家连接
                                      ├─ 权威对局快照
                                      ├─ 击球与回合校验
                                      └─ WebSocket Hibernation
```

每个六位房间码通过 `ROOMS.getByName(code)` 稳定映射到一个 Durable Object。不同房间互相隔离，同一房间的消息天然串行处理。

## 本地验证

```bash
npm ci
npm run check
npm run build
npm run dev
```

访问 `http://localhost:8787`。

另开一个终端运行双客户端烟测：

```bash
npm run smoke:cloudflare -- http://127.0.0.1:8787
```

## CLI 部署

```bash
npx wrangler login
npm run deploy
```

首次发布时，Wrangler 会按照 `wrangler.jsonc` 中的 `v1` migration 创建 SQLite-backed `PoolRoom` Durable Object class。

部署前不会写入任何业务密钥。Cloudflare 登录信息由 Wrangler 保存在开发者自己的系统配置目录中，不应提交到 Git。

## Git 分支部署

推荐让 Render 继续监听 `main`，Cloudflare Workers Builds 监听 `deploy/cloudflare`：

1. 在 Cloudflare Dashboard 创建 Worker，并连接 GitHub 仓库。
2. Production branch 选择 `deploy/cloudflare`。
3. Build command 使用 `npm run build`。
4. Deploy command 使用 `npx wrangler deploy`。
5. Root directory 保持仓库根目录。

也可以使用 CI Token 部署。Token 至少需要 Workers Scripts、Workers Durable Objects 和 Account Settings 的对应编辑/读取权限；不要把 Token 写入仓库。

## 免费额度注意事项

- 免费计划只支持 SQLite-backed Durable Objects，本项目已经按此配置。
- 瞄准同步最高约 20Hz，但 WebSocket 入站消息按 Cloudflare 的消息折算规则计费。
- Worker 发布新版本时，现有 WebSocket 可能断开；客户端会明确显示断线状态，需要重新进入房间。
- 普通 Cloudflare 全球网络在中国大陆的延迟需要用真实设备实测，必要时绑定自定义域名并观察各运营商表现。

## 常用命令

```bash
npm run dev             # 本地完整 Cloudflare 运行时
npm run dev:web         # 仅前端 Vite HMR，不提供联网房间
npm run check           # 浏览器端 + Worker TypeScript 检查
npm run build           # 构建静态资源
npm run deploy          # 检查、构建并部署
npm run smoke:cloudflare -- https://your-domain.example
```
