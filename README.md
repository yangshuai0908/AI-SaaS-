# AI 公文智能处理工作流

一个可本地运行的多用户 AI 公文工作流 Demo：填写公文需求 → DeepSeek 流式生成 → 人工确认 → 飞书群机器人推送 → 查看执行记录。

项目使用真实接口链路，不伪造生成或推送成功。未配置 DeepSeek / 飞书凭证时，接口会明确返回“未配置”，不会展示虚假的成功结果。

## 功能概览

- **账号与安全**：注册、登录、退出、修改密码、HttpOnly 会话 Cookie、登录路由保护。
- **多用户隔离**：每个账号拥有独立的密钥、工作流、执行记录和仪表盘统计。
- **密钥加密**：DeepSeek API Key、飞书 Webhook 和签名密钥使用 AES-256-GCM 加密保存。
- **AI 公文生成**：通过 SSE 流式输出正文，支持取消、重新生成和人工编辑。
- **人工确认推送**：生成完成后由用户确认，再向绑定的飞书群发送真实消息。
- **执行记录**：记录工作流节点、耗时、生成内容、错误信息和飞书响应。
- **运维能力**：SQLite 持久化、结构化脱敏日志、数据库备份、自动化测试和 CI。

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 前端 | Vue 3、Vite、TypeScript、Pinia、Vue Router、Tailwind CSS、Ant Design Vue、Axios、ECharts |
| 后端 | Node.js、Express、TypeScript ESM、Axios、Helmet、express-rate-limit |
| 存储 | Node.js 内置 SQLite |
| 安全 | scrypt 密码哈希、AES-256-GCM 密钥加密、HttpOnly Cookie、来源校验 |
| 测试与运维 | Node.js Test Runner、GitHub Actions、SQLite `VACUUM INTO` 备份 |

## 快速开始

### 1. 环境要求

- Node.js >= 22.5
- npm >= 10

项目使用 Node.js 内置的 `node:sqlite`，低于该版本无法运行。

### 2. 安装依赖

```bash
npm install
```

### 3. 启动开发环境

```bash
npm run dev
```

启动后访问：

- 前端：http://localhost:5173
- 后端：http://localhost:3001
- 健康检查：http://localhost:3001/api/health

前端开发服务器会把 `/api` 请求代理到后端。

### 4. 登录或注册

首次启动会自动创建 bootstrap 管理员账号。

- 默认邮箱：`admin@example.com`
- 如果没有设置 `BOOTSTRAP_PASSWORD`，系统会生成随机密码，并写入：

```text
backend/data/bootstrap-credentials.json
```

也可以直接在登录页注册新账号。注册后会自动登录。

> `bootstrap-credentials.json` 包含敏感密码。登录并修改密码后，建议删除该文件。

## 配置 DeepSeek 和飞书

推荐在页面中配置：

1. 登录或注册账号。
2. 打开“账号与设置”。
3. 填写自己的 DeepSeek API Key、Base URL、模型名。
4. 填写飞书群自定义机器人的 Webhook；如启用签名校验，再填写签名密钥。
5. 点击“保存我的密钥”。
6. 使用“测试连通性”和“发送测试消息”验证真实配置。

每个账号都需要配置自己的密钥。完整密钥只在服务端使用，页面只显示脱敏尾号和“已配置 / 未配置”状态。

### 使用 `.env` 预配置 bootstrap 账号

Linux / macOS：

```bash
cp backend/.env.example backend/.env
```

Windows PowerShell：

```powershell
Copy-Item backend/.env.example backend/.env
```

然后按需填写：

```env
BOOTSTRAP_EMAIL=admin@example.com
BOOTSTRAP_PASSWORD=your-strong-password
MASTER_KEY=your-fixed-master-key
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
FEISHU_WEBHOOK_URL=
FEISHU_WEBHOOK_SECRET=
FEISHU_BOT_NAME=AI 公文助手
```

`.env` 中的 DeepSeek / 飞书配置只用于初始化或补充 bootstrap 账号。新注册账号不会继承这些值，必须在页面中配置自己的密钥。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3001` | 后端监听端口 |
| `CLIENT_ORIGINS` | 本地前端地址 | 允许跨域访问的前端来源，多个地址用逗号分隔 |
| `DATA_DIR` | `backend/data` | SQLite、备份和日志所在目录 |
| `MASTER_KEY` | 自动生成 | 凭据加密主密钥；生产环境必须固定 |
| `BOOTSTRAP_EMAIL` | `admin@example.com` | 首个管理员邮箱 |
| `BOOTSTRAP_PASSWORD` | 自动生成 | 首个管理员密码 |
| `DEEPSEEK_API_KEY` | 空 | bootstrap 账号的 DeepSeek API Key |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com/v1` | 兼容 OpenAI Chat Completions 的接口地址 |
| `DEEPSEEK_MODEL` | `deepseek-chat` | DeepSeek 模型名 |
| `FEISHU_WEBHOOK_URL` | 空 | bootstrap 账号的飞书机器人 Webhook |
| `FEISHU_WEBHOOK_SECRET` | 空 | 飞书签名密钥，可选 |
| `FEISHU_BOT_NAME` | `AI 公文助手` | 页面展示的机器人名称 |

如果未设置 `MASTER_KEY`，系统会自动生成并保存到：

```text
backend/data/master.key
```

> `MASTER_KEY` 或 `master.key` 丢失后，已加密保存的账号密钥将无法解密。备份数据库时必须同时备份主密钥。

## 使用流程

1. 登录账号，在“账号与设置”中配置并测试 DeepSeek / 飞书。
2. 打开“AI 文档生成”，选择公文类型并填写标题、背景、要点、读者、语气和字数。
3. 点击“开始生成”，查看工作流节点状态和流式正文。
4. 生成完成后人工检查、修改正文。
5. 点击“确认并推送”，核对内容后发送到飞书群。
6. 在“执行记录”查看生成结果、节点耗时、错误信息和飞书响应。
7. 在“仪表盘”查看当前账号的统计数据。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 同时启动前后端开发服务 |
| `npm run dev:backend` | 只启动后端 |
| `npm run dev:frontend` | 只启动前端 |
| `npm run typecheck` | 运行前后端类型检查 |
| `npm run build` | 构建后端和前端 |
| `npm test` | 类型检查、构建并运行后端集成测试 |
| `npm run start` | 启动已构建的后端，并托管前端静态文件 |
| `npm run backup` | 创建 SQLite 一致性备份 |

### 单服务启动

先构建：

```bash
npm run build
```

再启动：

```bash
npm run start
```

此时 Express 会同时提供：

- `frontend/dist` 前端静态文件
- `/api` 后端接口
- `/api/health` 健康检查

本地通过 HTTP 验证时不要设置 `NODE_ENV=production`，否则会话 Cookie 会启用 `Secure`，浏览器无法通过普通 HTTP 保存 Cookie。

部署在 HTTPS 环境时再设置：

```bash
NODE_ENV=production npm run start
```

Windows PowerShell：

```powershell
$env:NODE_ENV = "production"
npm run start
```

## 自动化测试

运行：

```bash
npm test
```

测试会先执行类型检查和构建，再使用独立的临时数据目录启动后端，不会修改真实数据库。

覆盖范围：

- 健康检查和登录保护
- 注册、登录、修改密码、退出登录
- 修改密码后的会话失效
- 密钥加密存储、响应脱敏和账号隔离
- 工作流与执行记录隔离
- SSE 生成链路
- 飞书签名与推送链路
- 跨账号读取资源返回 404

测试使用本地模拟的 DeepSeek / 飞书上游，不会消耗真实额度，也不会向真实飞书群发送消息。

## 数据、日志与备份

默认数据目录：

```text
backend/data/
├── app.db
├── master.key
├── bootstrap-credentials.json
├── backups/
└── logs/
```

### 数据库

- 用户、会话、加密凭据、工作流和执行记录都保存在 `app.db`。
- 首次升级时会尝试把旧的 JSON 工作流和执行记录迁移到 bootstrap 账号。

### 日志

结构化日志默认位于：

```text
backend/data/logs/app.log
```

单个日志文件超过 1 MB 后会自动轮转。密码、Token、API Key、Webhook、Cookie 等敏感字段会被脱敏。

### 创建备份

```bash
npm run backup
```

默认备份位置：

```text
backend/data/backups/app-YYYYMMDD-HHMMSS.db
```

默认保留最近 7 份。可通过环境变量调整：

```bash
BACKUP_DIR=./backups BACKUP_KEEP=14 npm run backup
```

### 恢复备份

1. 停止后端服务。
2. 用备份文件覆盖 `backend/data/app.db`。
3. 恢复与备份对应的主密钥。
4. 重新启动服务。

恢复数据库时必须使用原来的 `MASTER_KEY` 或 `master.key`，否则账号密钥无法解密。

## 主要 API

公开接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/auth/session` | 探测当前会话；未登录时返回 `user: null` |
| POST | `/api/auth/register` | 注册并创建会话 |
| POST | `/api/auth/login` | 登录并创建会话 |
| POST | `/api/auth/logout` | 销毁请求中携带的会话 |

需要登录的接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/auth/me` | 当前账号 |
| POST | `/api/auth/password` | 修改密码并使该账号所有会话失效 |
| GET | `/api/dashboard/overview` | 当前账号仪表盘统计 |
| GET / POST | `/api/workflows` | 查询或创建工作流 |
| GET / PUT / DELETE | `/api/workflows/:id` | 查询、更新或删除工作流 |
| GET | `/api/executions` | 查询执行记录，支持 `status`、`q` |
| GET | `/api/executions/:id` | 查询执行详情 |
| GET | `/api/ai/status` | DeepSeek 配置状态 |
| POST | `/api/ai/test` | DeepSeek 连通性测试 |
| POST | `/api/ai/generate` | SSE 流式生成 |
| GET | `/api/feishu/status` | 飞书配置状态 |
| POST | `/api/feishu/test` | 发送飞书测试消息 |
| POST | `/api/feishu/send` | 人工确认后推送 |
| GET | `/api/settings/status` | 当前账号的脱敏配置状态 |
| POST | `/api/settings/credentials` | 保存当前账号的加密密钥 |

统一响应结构：

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

失败响应：

```json
{
  "code": 401,
  "message": "请先登录",
  "data": null
}
```

## 项目结构

```text
.
├── backend/
│   ├── src/
│   │   ├── middleware/     # 登录、来源校验
│   │   ├── routes/         # API 路由
│   │   ├── services/       # DeepSeek、飞书、加密、会话、日志
│   │   ├── storage/        # SQLite 与数据访问
│   │   └── utils/          # 参数校验和通用工具
│   ├── tests/              # 后端集成测试
│   └── data/               # 本地数据，已被 Git 忽略
├── frontend/
│   └── src/
│       ├── api/            # 前端接口封装
│       ├── components/     # 公共组件
│       ├── layouts/        # 主布局
│       ├── router/         # 路由与登录守卫
│       ├── stores/         # Pinia 状态
│       └── views/          # 登录、仪表盘、文档、执行记录、设置
├── scripts/backup.mjs      # SQLite 备份
├── .github/workflows/ci.yml
├── render.yaml
└── railway.json
```

## 故障排查

### `DeepSeek 未配置 API Key`

在当前账号的“账号与设置”中填写 DeepSeek API Key。bootstrap 账号也可以检查初始化时使用的 `backend/.env`。

### `飞书 Webhook 未配置`

在当前账号的“账号与设置”中填写机器人 Webhook，并确认该 Webhook 仍绑定到目标群。

### 飞书返回业务错误

飞书 HTTP 200 不代表业务成功，应以接口返回的 `success` 和 `message` 为准。常见原因包括签名错误、机器人被移除、消息频率限制或 Webhook 已失效。

### `请先登录`

会话有效期为 7 天。退出登录、修改密码或 Cookie 失效后需要重新登录。

### 登录后立即掉线

本地 HTTP 环境不要设置 `NODE_ENV=production`。生产模式会为会话 Cookie 添加 `Secure`，需要 HTTPS。

### 解密失败

确认当前 `MASTER_KEY` 或 `backend/data/master.key` 与保存密钥时一致。

### CORS 失败

确认前端地址已加入 `CLIENT_ORIGINS`。本地开发优先使用 Vite 的 `/api` 代理。

### 请求过于频繁

后端包含全局、按账号、生成和推送限流。等待限流窗口结束后重试。

### SQLite ExperimentalWarning

Node.js 22 运行时可能输出 `ExperimentalWarning: SQLite`。这是内置 SQLite 模块的提示，不代表数据库启动失败。

## 部署状态

仓库保留了 `render.yaml` 和 `railway.json` 作为可选部署配置，但当前项目没有部署到公网，也没有可访问的在线地址。

如果后续部署，需要至少满足：

- 使用 HTTPS
- 设置固定的 `MASTER_KEY`
- 设置独立的 `BOOTSTRAP_EMAIL` 和 `BOOTSTRAP_PASSWORD`
- 为 SQLite 数据目录配置持久化存储
- 为每个使用者创建独立账号，不共享 bootstrap 账号

只有完成真实部署，并验证健康检查、登录、DeepSeek 和飞书链路后，才应提供在线地址。
