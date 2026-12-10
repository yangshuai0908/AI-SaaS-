import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { sendDocumentMessage, sendTextMessage, validateMessage } from '../services/feishu.js'
import { durationSince, finishStep, startStep } from '../services/workflowRuntime.js'
import { getEffectiveCredentials } from '../services/userCredentials.js'
import { getExecution, updateExecution } from '../storage/executionStore.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'
import { feishuStatus } from '../utils/serviceStatus.js'

const router = Router()
const inFlight = new Set<string>()

const pushLimiter = rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `${req.user?.id ?? req.ip ?? 'unknown'}`,
  message: { code: 429, message: '推送请求过于频繁，请稍后重试', data: null },
})

router.get('/status', (req, res) => {
  const credentials = getEffectiveCredentials(currentUserId(req))
  sendOk(res, feishuStatus(credentials))
})

router.post(
  '/test',
  pushLimiter,
  asyncRoute(async (req, res) => {
    const credentials = getEffectiveCredentials(currentUserId(req))
    if (!credentials.webhookUrl) {
      throw new ApiError(503, '飞书 Webhook 未配置，无法测试推送')
    }
    const result = await sendTextMessage(
      '【连通性测试】AI 公文工作流测试消息。收到此消息表示 Webhook 配置正确。',
      credentials,
    )
    sendOk(res, result, result.message)
  }),
)

router.post(
  '/send',
  pushLimiter,
  asyncRoute(async (req, res) => {
    const userId = currentUserId(req)
    const body = (req.body ?? {}) as Record<string, unknown>
    const executionId = typeof body.executionId === 'string' ? body.executionId.trim() : ''
    if (!executionId) throw new ApiError(400, '缺少执行编号')

    const credentials = getEffectiveCredentials(userId)
    if (!credentials.webhookUrl) {
      throw new ApiError(503, '飞书 Webhook 未配置，无法推送')
    }
    const lockKey = `${userId}:${executionId}`
    if (inFlight.has(lockKey)) throw new ApiError(409, '该执行正在推送中，请勿重复提交')

    const execution = await getExecution(userId, executionId)
    if (!execution) throw new ApiError(404, '执行记录不存在')
    if (execution.pushResult?.success) throw new ApiError(409, '该执行已成功推送，请勿重复推送')
    if (execution.status !== 'awaiting_confirmation' && execution.status !== 'failed') {
      throw new ApiError(409, '当前执行状态不允许推送')
    }

    const content = validateMessage(typeof body.content === 'string' ? body.content : execution.output)
    inFlight.add(lockKey)
    try {
      startStep(execution.steps, 'step-push')
      await updateExecution(userId, executionId, { steps: execution.steps })

      const result = await sendDocumentMessage(
        {
          docType: execution.input.docType,
          title: execution.input.title,
          executionId,
        },
        content,
        credentials,
      )
      finishStep(execution.steps, 'step-push', result.success ? null : result.message)
      await updateExecution(userId, executionId, {
        status: result.success ? 'success' : 'failed',
        output: content,
        pushResult: result,
        steps: execution.steps,
        error: result.success ? null : result.message,
        finishedAt: new Date().toISOString(),
        duration: durationSince(execution.startedAt),
      })
      sendOk(res, result, result.message)
    } finally {
      inFlight.delete(lockKey)
    }
  }),
)

export default router
