# AI Workflow SaaS Demo --- Agent Instructions

## 目标

在当前工作区开发可在线部署的 AI 公文智能处理工作流 SaaS
Demo。核心链路：填写公文需求 → DeepSeek 流式生成 → 人工确认 →
飞书真实群消息推送 → 查看执行记录。不要只做静态页面，不得伪造 API
成功或部署成功。

## 强制技术约束

### 前端

-   Vue 3 + Vite
-   TypeScript，`.ts`/`.tsx` 和 Vue SFC 的 `<script setup lang="ts">`
-   Composition API
-   Tailwind CSS 作为主要样式方案
-   Ant Design Vue 作为业务组件库；Tailwind
    用于布局、间距、颜色、响应式和细节样式
-   Pinia、Vue Router、Axios、ECharts
-   统一 TypeScript 类型定义，避免
    `any`；接口请求、表单、工作流节点、执行记录均定义明确类型
-   不额外引入 UnoCSS 或其他原子化 CSS 框架

### 后端

-   Node.js + Express
-   TypeScript，使用 ES Modules
-   Axios 调用第三方 API
-   dotenv 管理环境变量
-   后端负责 DeepSeek 和飞书 API 请求
-   API Key、飞书 App Secret、Webhook
    等敏感信息不得出现在前端代码、浏览器存储、Git 仓库或日志中

### 工程原则

-   前后端分离，前端通过 `/api` 访问后端
-   代码模块化，组件职责清晰
-   所有异步请求有 loading、成功、失败状态
-   对用户输入和第三方 API 返回值进行必要校验
-   处理网络异常、超时、限流和第三方接口错误
-   不要为了演示而硬编码「成功」
-   开始前检查现有工作区；不得删除、覆盖或重建已有用户文件。已有项目应增量改造
-   每个阶段完成后执行类型检查、构建或测试，并修复错误

## 推荐目录

``` text
ai-workflow-saas/
├── frontend/
│   ├── src/
│   │   ├── api/                 # request.ts、dashboard.ts、workflow.ts、ai.ts、feishu.ts
│   │   ├── assets/
│   │   ├── components/          # AppSidebar、AppHeader、StatCard、WorkflowNode、ExecutionLog
│   │   ├── layouts/             # BasicLayout.vue
│   │   ├── router/              # index.ts
│   │   ├── stores/              # app.ts、workflow.ts
│   │   ├── types/               # API、Workflow、Execution、Feishu 等类型
│   │   ├── utils/
│   │   ├── views/
│   │   │   ├── dashboard/index.vue
│   │   │   ├── workflows/index.vue
│   │   │   ├── document/index.vue
│   │   │   ├── executions/index.vue
│   │   │   └── settings/index.vue
│   │   ├── App.vue
│   │   ├── main.ts
│   │   └── style.css
│   ├── index.html
│   ├── tailwind.config.js        # 按所选 Tailwind 版本配置
│   ├── postcss.config.js
│   └── vite.config.ts
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── routes/              # health、dashboard、workflow、ai、feishu
│   │   ├── services/            # deepseek、feishu、workflow
│   │   ├── storage/             # executionStore
│   │   ├── types/
│   │   └── app.ts
│   ├── .env.example
│   └── package.json
├── .gitignore
├── README.md
└── agent.md
```

## 产品页面

### 全局布局

专业、克制的企业级 SaaS 风格。左侧导航：仪表盘、工作流管理、AI
文档生成、执行记录、系统设置。顶部展示页面标题和服务状态。桌面端优先，兼容窄屏。使用
Tailwind CSS 实现响应式布局和统一视觉规范，Ant Design Vue
用于表格、表单、弹窗、消息提示等复杂业务组件。

### 仪表盘 `/dashboard`

展示工作流总数、执行次数、成功率、最近执行记录、执行趋势折线图、工作流类型分布、DeepSeek/飞书配置状态。统计数据从后端获取；临时演示数据必须明确标记。

### 工作流管理 `/workflows`

支持列表、新建、编辑、启用/停用、删除、详情。预置「AI
公文生成与飞书推送」工作流。无需实现通用低代码画布，但步骤和参数应可查看、配置。

### AI 文档生成 `/document`

左侧输入表单：公文类型（通知、报告、请示、会议纪要、其他）、标题/主题、背景资料、核心要点、目标读者、语气风格、字数要求。
右侧结果区：生成状态、公文正文编辑、字数统计、复制、重新生成、确认并推送。生成步骤显示：接收任务、整理提示词、调用
DeepSeek、生成文档、等待人工确认、推送飞书。状态至少
waiting/running/success/failed，失败展示原因和重试入口。
推送必须由用户人工确认，确认弹窗应展示目标群配置和内容摘要。

### 执行记录 `/executions`

展示执行编号、工作流、主题、开始时间、耗时、执行状态、推送状态。支持搜索、状态筛选、详情查看。详情包括输入摘要、AI
输出、节点耗时、错误信息和飞书响应。可先使用 JSON/SQLite
等轻量存储；若用内存存储，README 必须说明重启后数据会清空。

### 系统设置 `/settings`

展示 DeepSeek
和飞书配置状态、连通性测试、配置说明。前端只显示已配置/未配置及脱敏状态，不回显密钥。

## DeepSeek 接入

-   服务端环境变量：`DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL`。
-   后端封装 `services/deepseek.ts`，使用兼容 OpenAI Chat Completions
    的请求格式。
-   `POST /api/ai/generate` 使用 SSE 流式输出；`GET /api/ai/status`
    返回配置状态。
-   前端用 Fetch + ReadableStream 解析 SSE，正确处理跨 chunk
    分割、`data:` 行、`[DONE]`、异常、超时、断网和用户取消。
-   连接断开时取消上游请求。不得把 API Key 返回前端。
-   Prompt
    应包含角色、任务、输入资料、格式约束；要求模型不得编造事实，缺失信息应标记待补充。

## 飞书真实推送

优先实现飞书群自定义机器人 Webhook 模式，封装在 `services/feishu.ts`。 -
环境变量：`FEISHU_WEBHOOK_URL`、可选
`FEISHU_WEBHOOK_SECRET`、`FEISHU_BOT_NAME`。 - 提供
`GET /api/feishu/status`、`POST /api/feishu/test`、`POST /api/feishu/send`。 -
支持文本或富文本消息；检查飞书业务错误码，HTTP 200 不代表发送成功。 -
配置签名密钥时按飞书官方规则签名。设置超时，校验内容非空和长度。 -
日志不得打印完整 Webhook URL 或
Secret。未配置时明确显示未配置，不得假装发送成功。 - Webhook
通常绑定特定群，不要假装可任意选择所有群；只有一个 Webhook
时显示对应配置名称即可。

## 工作流执行

创建
executionId，初始化节点，记录节点状态、开始/结束时间、耗时和错误。AI
生成和飞书推送分开：生成结束后等待用户确认，再调用推送接口。保存执行记录及推送结果。定义明确类型： -
Workflow：id、name、description、enabled、steps、updatedAt -
Execution：id、workflowId、workflowName、input、output、status、startedAt、finishedAt、duration、steps、pushResult -
Step：id、name、status、startedAt、finishedAt、duration、error

## API 清单

-   `GET /api/health`
-   `GET /api/dashboard/overview`
-   `GET /api/workflows`
-   `POST /api/workflows`
-   `PUT /api/workflows/:id`
-   `DELETE /api/workflows/:id`
-   `GET /api/executions`
-   `GET /api/executions/:id`
-   `POST /api/ai/generate`（SSE）
-   `GET /api/ai/status`
-   `GET /api/feishu/status`
-   `POST /api/feishu/test`
-   `POST /api/feishu/send`

响应结构尽量统一，并为成功与错误响应定义 TypeScript
类型。错误响应不包含堆栈、密钥或环境变量。

## 安全与部署

-   提供 `.env.example`，`.gitignore` 忽略
    `.env`、`node_modules`、构建产物、日志和本地数据库。
-   Express 设置 JSON body 限制、CORS
    白名单、基础安全响应头、超时和基础频率限制。
-   生产环境不返回详细错误堆栈。
-   提供健康检查。配置 Vite 开发代理。
-   README 说明安装、启动、环境变量、类型检查、构建、部署和故障排查。
-   部署前先列出托管平台选择、成本和所需账号，等待用户确认；不得擅自购买服务。
-   只有真实部署并验证公网 URL 后才可报告部署完成。

## 开发阶段（必须按顺序执行）

0.  检查工作区、文件、Node/npm 版本；先报告计划，不覆盖已有文件。
1.  初始化前后端、依赖、Vite 代理、Tailwind、TypeScript 配置、Express
    健康检查；分别启动并验证，执行类型检查和前端构建。
2.  实现路由、Pinia、Ant Design Vue、Tailwind
    全局样式、全局布局、导航和仪表盘。
3.  实现工作流列表、新建、编辑、启停、删除和详情。
4.  实现 DeepSeek 服务端调用、SSE、取消生成、错误处理和文档编辑。
5.  实现工作流节点状态、执行日志、详情和统计。
6.  实现飞书状态检测、测试推送、人工确认后的真实推送和结果记录。
7.  执行类型检查、构建、接口和核心流程测试，检查敏感信息泄露并修复问题。
8.  提供部署平台选项，用户确认后部署；验证公网访问、健康检查、DeepSeek
    和飞书链路。

每阶段完成后汇报：新增/修改文件、实现功能、执行的验证命令及结果、未完成事项、下一阶段计划。

## 最终验收

-   Vue3 前端和 Express 后端可运行
-   TypeScript 类型检查通过
-   Tailwind CSS 正常生效
-   SaaS 页面完整，导航与交互可用
-   DeepSeek 真实流式生成
-   飞书真实群消息推送
-   人工确认后才推送
-   工作流节点状态、执行日志、执行记录和仪表盘统计
-   `.env.example`、`.gitignore`、README 完整
-   构建成功、核心接口验证通过
-   在线部署地址（仅在部署和公网验证成功后提供）
-   1～2 分钟演示操作步骤

## 给 Agent 的执行指令

请直接在当前工作区实施，不要只输出教程或代码片段。先检查现有项目，再按阶段完成。缺少
API Key、飞书 Webhook
或部署账号时，先完成不依赖凭证的部分，并列出需要用户配置的项目；不得伪造真实调用、测试或部署结果。优先保证核心链路可靠：**填写公文需求
→ DeepSeek 流式生成 → 人工确认 → 飞书真实推送 → 执行记录可查看。**
