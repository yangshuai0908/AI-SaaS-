import { Router } from 'express'
import { sendDocumentMessage, sendTextMessage, validateMessage } from '../services/feishu.js'
import { durationSince, finishStep, startStep } from '../services/workflowRuntime.js'
import { getExecution, updateExecution } from '../storage/executionStore.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { sendOk } from '../utils/response.js'
import { feishuStatus } from '../utils/serviceStatus.js'

const router = Router()
const inFlight = new Set<string>()

router.get('/status', (_req, res) => {
  sendOk(res, feishuStatus())
})

router.post(
  '/test',
  asyncRoute(async (_req, res) => {
    if (!feishuStatus().configured) {
      throw new ApiError(503, '飞书 Webhook 未配置，无法测试推送')
    }
    const result = await sendTextMessage('【连通性测试】AI 公文工作流测试消息。收到此消息表示 Webhook 配置正确。')
    sendOk(res, result, result.message)
  }),
)

router.post(
  '/send',
  asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const executionId = typeof body.executionId === 'string' ? body.executionId.trim() : ''
    if (!executionId) throw new ApiError(400, '缺少执行编号')
    if (!feishuStatus().configured) {
      throw new ApiError(503, '飞书 Webhook 未配置，无法推送')
    }
    if (inFlight.has(executionId)) throw new ApiError(409, '该执行正在推送中，请勿重复提交')

    const execution = await getExecution(executionId)
    if (!execution) throw new ApiError(404, '执行记录不存在')
    if (execution.pushResult?.success) throw new ApiError(409, '该执行已成功推送，请勿重复推送')
    if (execution.status !== 'awaiting_confirmation' && execution.status !== 'failed') {
      throw new ApiError(409, '当前执行状态不允许推送')
    }

    const content = validateMessage(typeof body.content === 'string' ? body.content : execution.output)
    inFlight.add(executionId)
    try {
      startStep(execution.steps, 'step-push')
      await updateExecution(executionId, { steps: execution.steps })

      const result = await sendDocumentMessage(
        {
          docType: execution.input.docType,
          title: execution.input.title,
          executionId,
        },
        content,
      )
      finishStep(execution.steps, 'step-push', result.success ? null : result.message)
      await updateExecution(executionId, {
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
      inFlight.delete(executionId)
    }
  }),
)

export default router
