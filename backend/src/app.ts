import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { config } from './config/index.js'
import aiRouter from './routes/ai.js'
import authRouter from './routes/auth.js'
import dashboardRouter from './routes/dashboard.js'
import executionRouter from './routes/execution.js'
import feishuRouter from './routes/feishu.js'
import healthRouter from './routes/health.js'
import settingsRouter from './routes/settings.js'
import workflowRouter from './routes/workflow.js'
import { authMiddleware, originGuard, requireAuth } from './middleware/auth.js'
import { log, requestLogger } from './services/logger.js'
import { purgeExpiredSessions } from './services/session.js'
import { ApiError } from './types/api.js'
import { sendOk } from './utils/response.js'

const app = express()
const frontendDist = path.resolve(process.cwd(), '../frontend/dist')
const hasFrontendBuild = existsSync(path.join(frontendDist, 'index.html'))

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: config.clientOrigins, credentials: true }))
app.use(express.json({ limit: config.requestBodyLimit }))
app.use((req, _res, next) => {
  req.requestId = randomUUID()
  next()
})
app.use(requestLogger)

app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 180,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { code: 429, message: '请求过于频繁，请稍后重试', data: null },
  }),
)
app.use('/api', originGuard)
app.use('/api', authMiddleware)

app.use('/api/health', healthRouter)
app.use('/api/auth', authRouter)

app.use('/api', requireAuth)
app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => req.user?.id ?? `ip:${req.ip ?? 'unknown'}`,
    message: { code: 429, message: '当前账号请求过于频繁，请稍后重试', data: null },
  }),
)

app.use('/api/dashboard', dashboardRouter)
app.use('/api/workflows', workflowRouter)
app.use('/api/ai', aiRouter)
app.use('/api/executions', executionRouter)
app.use('/api/feishu', feishuRouter)
app.use('/api/settings', settingsRouter)

app.use('/api', (_req, _res, next) => {
  next(new ApiError(404, '接口不存在'))
})

if (hasFrontendBuild) {
  app.use(express.static(frontendDist, { index: false }))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next()
      return
    }
    res.sendFile(path.join(frontendDist, 'index.html'))
  })
}

app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof ApiError) {
    log('warn', 'api_error', { requestId: req.requestId, userId: req.user?.id, status: error.status, message: error.message })
    res.status(error.status).json({ code: error.code, message: error.message, data: null })
    return
  }
  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ code: 400, message: '请求体 JSON 格式错误', data: null })
    return
  }
  log('error', 'unhandled_error', { requestId: req.requestId, userId: req.user?.id, message: error instanceof Error ? error.message : 'unknown error' })
  res.status(500).json({ code: 500, message: '服务内部错误', data: null })
})

if (!hasFrontendBuild) {
  app.get('/', (_req, res) => {
    sendOk(res, { name: 'AI Workflow SaaS API', docs: '/api/health' })
  })
}

setInterval(() => purgeExpiredSessions(), 60 * 60 * 1000).unref()

app.listen(config.port, () => {
  log('info', 'server_started', { port: config.port, production: config.isProduction })
  console.log(`[server] API listening on http://localhost:${config.port}`)
})
