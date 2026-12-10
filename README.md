# AI 公文智能处理工作流 SaaS Demo

核心链路：填写公文需求 → DeepSeek 流式生成 → 人工确认 → 飞书群机器人真实推送 → 执行记录可查看。

本项目不使用伪造的成功结果。未配置 API Key / Webhook 时，相关接口会明确返回“未配置”，前端显示未配置状态。

## 技术栈

- 前端：Vue 3、Vite、TypeScript、Composition API、Tailwind CSS、Ant Design Vue、Pinia、Vue Router、Axios、ECharts
- 后端：Node.js、Express、TypeScript（ES Modules）、Axios、dotenv
- 存储：`backend/data/*.json`（JSON 文件，重启后保留；删除文件即可重置）

## 环境要求与安装

需要 Node.js >= 20、npm >= 10。

```bash
npm install
```

复制环境变量模板并填写真实凭证：

```bash
cp backend/.env.example backend/.env
```

| 变量 | 说明 |
| --- | --- |
| `PORT` | 后端端口，默认 `3001` |
| `CLIENT_ORIGINS` | 允许访问的前端来源，逗号分隔 |
| `DEEPSEEK_API_KEY` | DeepSeek 真实 API Key，缺失时无法生成 |
| `DEEPSEEK_BASE_URL` | 兼容 OpenAI Chat Completions 的地址 |
| `DEEPSEEK_MODEL` | 模型名，如 `deepseek-chat` |
| `FEISHU_WEBHOOK_URL` | 飞书群自定义机器人 Webhook 地址 |
| `FEISHU_WEBHOOK_SECRET` | 可选，飞书签名校验密钥 |
| `FEISHU_BOT_NAME` | 前端展示的机器人/群配置名称 |

`.env` 已被 `.gitignore` 忽略；密钥仅在服务端使用，不返回前端、不写入日志。

### 发给别人使用

不要把 `backend/.env` 一起发出去。对方拿到项目后有两种方式配置自己的密钥：

1. 启动后打开 **系统设置**，在“配置我的密钥”中填写自己的 DeepSeek / 飞书凭证，保存后写入对方自己的 `backend/.env` 并立即生效。
2. 手动复制 `backend/.env.example` 为 `backend/.env` 后填写。

本机访问 `/api/settings/credentials` 无需令牌；如果部署到公网，必须先在服务端 `.env` 设置 `ADMIN_SETUP_TOKEN`，然后在系统设置页输入该令牌才能修改密钥。前端不会保存密钥，接口只返回脱敏尾号和“已配置/未配置”状态。

## 本地开发

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001
- Vite 已将 `/api` 代理到后端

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

生产启动（先构建，再启动单个 Node 服务）：

```bash
npm run build
npm run start
```

构建完成后，Express 会同时提供 `frontend/dist` 静态文件和 `/api` 接口，因此生产环境只需要一个 Web 服务。健康检查路径是 `/api/health`。

## 主要 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/dashboard/overview` | 仪表盘统计 |
| GET/POST/PUT/DELETE | `/api/workflows[/:id]` | 工作流管理 |
| GET | `/api/executions[/:id]` | 执行记录与详情（支持 `status`、`q` 查询参数） |
| GET | `/api/ai/status` | DeepSeek 配置状态 |
| POST | `/api/ai/test` | DeepSeek 连通性测试 |
| POST | `/api/ai/generate` | SSE 流式生成 |
| GET | `/api/feishu/status` | 飞书配置状态 |
| POST | `/api/feishu/test` | 发送飞书测试消息 |
| POST | `/api/feishu/send` | 人工确认后真实推送 |
| GET | `/api/settings/status` | 配置状态与脱敏信息 |
| POST | `/api/settings/credentials` | 保存自己的密钥到服务端 `.env` |

统一响应结构：成功 `{ code: 0, message, data }`；失败 `{ code: number, message, data: null }`。

## 1～2 分钟演示步骤

1. 新使用者先打开 `/settings`，在“配置我的密钥”中填写自己的 DeepSeek / 飞书凭证；确认均显示“已配置”后可点击测试按钮验证真实连通性。
2. 打开 `/document`，选择公文类型、填写标题、背景资料、核心要点、读者与字数。
3. 点击“开始生成”，右侧节点会依次变化，正文逐字流式输出；可随时取消。
4. 生成完成后在正文区人工修改，点击“复制”或“重新生成”。
5. 点击“确认并推送”，在弹窗中核对目标群和内容摘要，确认后真实发送飞书消息。
6. 打开 `/executions` 查看执行编号、节点耗时、AI 输出和飞书响应；打开 `/dashboard` 查看统计。

未配置凭证时，第 1 步会显示未配置，第 3/5 步会被后端拒绝，不会出现假的生成或推送成功。

## 故障排查

- `DeepSeek 未配置 API Key`：检查 `backend/.env` 是否填写 `DEEPSEEK_API_KEY`，修改后重启后端。
- `飞书 Webhook 未配置`：检查 `FEISHU_WEBHOOK_URL`，并确认 Webhook 所属群就是目标群。
- `飞书返回业务错误`：飞书 HTTP 200 也可能业务失败；以接口返回的 `success` 与 `message` 为准，常见原因为签名错误、机器人被移除或频率限制。
- CORS 失败：确认前端来源已加入 `CLIENT_ORIGINS`，并使用 Vite 代理或生产反向代理。
- 请求过于频繁：后端对 `/api` 做了每分钟 180 次的限流。
- SSE 中断：前端会取消上游请求，并记录失败执行；可点击“重新生成”。

## GitHub + 免费平台部署（无需服务器）

GitHub 只负责存代码；Express 后端需要运行在 Render 或 Railway 等平台。仓库中已提供 `render.yaml` 和 `railway.json`。

### 发布代码到 GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin <你的 GitHub 仓库地址>
git push -u origin main
```

`backend/.env` 已被 `.gitignore` 忽略，不会被提交。不要手动 `git add -f backend/.env`。

### Render

1. 注册 Render 账号并用 GitHub 登录。
2. 新建 Web Service，连接你的 GitHub 仓库。
3. Render 会识别 `render.yaml`，或直接设置：
   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start`
   - Health Check Path: `/api/health`
4. 在 Render 的环境变量中设置自己的 `DEEPSEEK_API_KEY`、`FEISHU_WEBHOOK_URL` 等；如允许在页面中修改密钥，再设置 `ADMIN_SETUP_TOKEN`。
5. 部署完成后访问 Render 给出的 `onrender.com` 地址。

免费 Web Service 空闲约 15 分钟会休眠，首次访问可能需要等待唤醒；付费实例不会休眠。

### Railway

1. 注册 Railway 账号并用 GitHub 登录。
2. 新建 Project，从 GitHub 仓库部署。
3. `railway.json` 会设置构建和启动命令。
4. 在 Railway 环境变量中配置自己的密钥和可选的 `ADMIN_SETUP_TOKEN`。
5. 生成公网域名后，用 `/api/health` 验证。

Railway 新账号有 30 天试用额度，之后按使用量计费；具体价格以官网为准。

### 让别人使用你发布的项目

别人可以 Fork 你的 GitHub 仓库，然后在自己的 Render/Railway 账号中部署一份，并配置自己的 DeepSeek / 飞书密钥。这样他们不会使用你的密钥。

如果多人共用你部署好的同一个网址，则他们看到的是同一份服务端配置，不能做到各自密钥隔离；那需要额外的账号体系和多租户密钥存储。

本项目尚未由我实际部署。只有真实部署且公网健康检查、DeepSeek 和飞书链路都通过后，才会提供在线地址。
