# AI 公文智能处理工作流 SaaS Demo

核心链路：注册登录 → 填写公文需求 → DeepSeek 流式生成 → 人工确认 → 飞书群机器人真实推送 → 执行记录可查看。

本项目不使用伪造的成功结果。未配置 API Key / Webhook 时，相关接口会明确返回“未配置”，前端显示未配置状态。每个账号拥有独立的密钥、工作流和执行记录。

## 技术栈

- 前端：Vue 3、Vite、TypeScript、Composition API、Tailwind CSS、Ant Design Vue、Pinia、Vue Router、Axios、ECharts
- 后端：Node.js、Express、TypeScript（ES Modules）、Axios、dotenv、Helmet、express-rate-limit
- 存储：Node.js 内置 SQLite，数据文件默认位于 `backend/data/app.db`
- 安全：scrypt 密码哈希、HttpOnly 会话 Cookie、AES-256-GCM 密钥加密、来源校验、按账号限流、结构化日志脱敏

## 环境要求与安装

需要 Node.js >= 22.5（使用内置 `node:sqlite`）、npm >= 10。

```bash
npm install
```

可选：复制环境变量模板。

```bash
cp backend/.env.example backend/.env
```

| 变量 | 说明 |
| --- | --- |
| `PORT` | 后端端口，默认 `3001` |
| `CLIENT_ORIGINS` | 允许访问的前端来源，逗号分隔 |
| `DATA_DIR` | 数据目录，默认 `backend/data`；数据库、密钥、备份和日志都在这里 |
| `MASTER_KEY` | 凭据加密主密钥。生产环境必须固定；不填时自动生成到 `data/master.key` |
| `BOOTSTRAP_EMAIL` | 首个管理员邮箱，默认 `admin@example.com` |
| `BOOTSTRAP_PASSWORD` | 首个管理员密码；不填时生成随机密码并写入 `data/bootstrap-credentials.json` |
| `DEEPSEEK_API_KEY` | DeepSeek 真实 API Key，仅被首个 bootstrap 账号继承 |
| `DEEPSEEK_BASE_URL` | 兼容 OpenAI Chat Completions 的地址 |
| `DEEPSEEK_MODEL` | 模型名，如 `deepseek-chat` |
| `FEISHU_WEBHOOK_URL` | 飞书群自定义机器人 Webhook，仅被首个 bootstrap 账号继承 |
| `FEISHU_WEBHOOK_SECRET` | 可选，飞书签名校验密钥 |
| `FEISHU_BOT_NAME` | 前端展示的机器人/群配置名称 |

`.env`、`data/`、密钥和日志均已被 `.gitignore` 忽略；密钥仅在服务端使用，不返回完整值、不写入日志。

> 重要：`MASTER_KEY` 或 `data/master.key` 一旦丢失或更换，已加密保存的账号密钥将无法解密。请妥善备份。

## 首次启动与账号

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001
- Vite 已将 `/api` 代理到后端

首次启动会创建 bootstrap 管理员：

- 如果在 `.env` 设置了 `BOOTSTRAP_PASSWORD`，使用该密码登录。
- 如果没有设置，请查看 `backend/data/bootstrap-credentials.json` 获取随机密码，登录后建议在“账号与设置”中修改。

登录页也可以直接注册新账号。新账号不会继承 `.env` 中的 DeepSeek / 飞书密钥，必须在该账号的“账号与设置”中填写自己的密钥。

## 发给别人使用

不要把 `backend/.env`、`backend/data/` 或 `master.key` 一起发出去。对方拿到项目后：

1. 自行安装依赖并启动。
2. 用随机生成的 bootstrap 密码登录，或直接注册自己的账号。
3. 在“账号与设置”中填写自己的 DeepSeek / 飞书凭证。

密钥经过 AES-256-GCM 加密后写入当前账号的数据库记录，不写入浏览器，接口只返回脱敏尾号和“已配置/未配置”状态。`bootstrap` 账号可继承初始 `.env` 中的值；其他账号完全隔离。

## 本地开发与检查

单独启动：

```bash
npm run dev:backend
npm run dev:frontend
```

类型检查与构建：

```bash
npm run typecheck
npm run build
```

自动化测试（会构建项目，并用临时数据目录启动独立服务，不接触真实数据）：

```bash
npm test
```

测试覆盖：公开健康检查、登录保护、注册/登录/改密/退出、密钥加密存储与脱敏、两账号密钥和工作流隔离、真实 SSE 生成链路、飞书签名推送、执行记录隔离。

生产启动（先构建，再启动单个 Node 服务）：

```bash
npm run build
npm run start
```

构建完成后，Express 会同时提供 `frontend/dist` 静态文件和 `/api` 接口，因此生产环境只需要一个 Web 服务。健康检查路径是 `/api/health`。

## 备份与恢复

创建 SQLite 一致性备份：

```bash
npm run backup
```

默认写入 `backend/data/backups/app-YYYYMMDD-HHMMSS.db`，保留最近 7 份。可用 `BACKUP_DIR`、`BACKUP_KEEP` 调整。

恢复时先停止服务，再用备份文件覆盖 `backend/data/app.db`。恢复数据库时必须使用原来的 `MASTER_KEY` / `master.key`，否则新账号的密钥无法解密。结构化日志位于 `backend/data/logs/app.log`，超过 1 MB 会自动轮转，敏感字段会脱敏。

## 主要 API

除 `/api/health` 和 `/api/auth/register|login` 外，所有接口都需要登录 Cookie。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/register` | 注册并创建会话 |
| POST | `/api/auth/login` | 登录并创建会话 |
| POST | `/api/auth/logout` | 退出并销毁会话 |
| GET | `/api/auth/session` | 公开探测当前会话，未登录返回 `user: null` |
| GET | `/api/auth/me` | 当前账号（需要登录） |
| POST | `/api/auth/password` | 修改密码并使该账号所有会话失效 |
| GET | `/api/dashboard/overview` | 当前账号仪表盘统计 |
| GET/POST/PUT/DELETE | `/api/workflows[/:id]` | 当前账号工作流管理 |
| GET | `/api/executions[/:id]` | 当前账号执行记录与详情（支持 `status`、`q`） |
| GET | `/api/ai/status` | DeepSeek 配置状态 |
| POST | `/api/ai/test` | DeepSeek 连通性测试 |
| POST | `/api/ai/generate` | SSE 流式生成 |
| GET | `/api/feishu/status` | 飞书配置状态 |
| POST | `/api/feishu/test` | 发送飞书测试消息 |
| POST | `/api/feishu/send` | 人工确认后真实推送 |
| GET | `/api/settings/status` | 当前账号配置状态与脱敏信息 |
| POST | `/api/settings/credentials` | 保存当前账号的加密密钥 |

统一响应结构：成功 `{ code: 0, message, data }`；失败 `{ code: number, message, data: null }`。

## 1～2 分钟演示步骤

1. 登录 bootstrap 账号或注册新账号；新账号先在“账号与设置”填写自己的 DeepSeek / 飞书凭证，确认显示“已配置”后可点击测试按钮验证真实连通性。
2. 打开 `/document`，选择公文类型、填写标题、背景资料、核心要点、读者与字数。
3. 点击“开始生成”，右侧节点会依次变化，正文逐字流式输出；可随时取消。
4. 生成完成后在正文区人工修改，点击“复制”或“重新生成”。
5. 点击“确认并推送”，在弹窗中核对目标群和内容摘要，确认后真实发送飞书消息。
6. 打开 `/executions` 查看执行编号、节点耗时、AI 输出和飞书响应；打开 `/dashboard` 查看统计。
7. 用第二个账号登录，确认看不到第一个账号的配置、工作流和执行记录。

未配置凭证时，第 1 步会显示未配置，第 3/5 步会被后端拒绝，不会出现假的生成或推送成功。

## 故障排查

- `DeepSeek 未配置 API Key`：在当前账号的“账号与设置”中填写；bootstrap 账号也可检查 `backend/.env`。
- `飞书 Webhook 未配置`：在当前账号的“账号与设置”中填写，并确认 Webhook 所属群就是目标群。
- `飞书返回业务错误`：飞书 HTTP 200 也可能业务失败；以接口返回的 `success` 与 `message` 为准，常见原因为签名错误、机器人被移除或频率限制。
- `请先登录`：会话有效期为 7 天；退出登录或修改密码后需要重新登录。
- CORS 失败：确认前端来源已加入 `CLIENT_ORIGINS`，并使用 Vite 代理或生产反向代理。
- 请求过于频繁：后端对 `/api` 做全局和按账号限流；稍后重试即可。
- SSE 中断：前端会取消上游请求，并记录失败执行；可点击“重新生成”。
- 解密失败：确认 `MASTER_KEY` / `master.key` 与创建密钥时一致。

## 部署说明

仓库保留 `render.yaml` 和 `railway.json` 作为可选部署配置。若部署到公网，务必设置固定的 `MASTER_KEY`、`BOOTSTRAP_EMAIL`、`BOOTSTRAP_PASSWORD`，并为每个使用者分配独立账号；不要共享 bootstrap 账号。

本项目尚未由我实际部署，也没有可访问的公网地址。只有真实部署且公网健康检查、登录、DeepSeek 和飞书链路都通过后，才会提供在线地址。
