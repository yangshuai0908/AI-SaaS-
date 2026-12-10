import { randomUUID } from 'node:crypto'
import axios from 'axios'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { streamDeepSeek } from '../services/deepseek.js'
import { getEffectiveCredentials } from '../services/userCredentials.js'
import {
  buildExecution,
  createInitialSteps,
  durationSince,
  finishStep,
  startStep,
} from '../services/workflowRuntime.js'
import { createExecution, updateExecution } from '../storage/executionStore.js'
import { ensureDefaultWorkflow } from '../storage/workflowStore.js'
import { ApiError } from '../types/api.js'
import type { ExecutionStep } from '../types/domain.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'
import { deepseekStatus } from '../utils/serviceStatus.js'
import { parseDocumentInput } from '../utils/validation.js'

const router = Router()

const generateLimiter = rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? `ip:${req.ip ?? 'unknown'}`,
  message: { code: 429, message: '生成请求过于频繁，请稍后重试', data: null },
})

router.get('/status', (req, res) => {
  const credentials = getEffectiveCredentials(currentUserId(req))
  sendOk(res, deepseekStatus(credentials))
})

router.post(
  '/test',
  asyncRoute(async (req, res) => {
    const credentials = getEffectiveCredentials(currentUserId(req))
    if (!credentials.apiKey) throw new ApiError(503, 'DeepSeek 未配置 API Key，无法测试')
    try {
      const response = await axios.post(
        `${credentials.baseUrl.replace(/\/$/, '')}/chat/completions`,
        {
          model: credentials.model,
          stream: false,
          max_tokens: 32,
          messages: [{ role: 'user', content: '请只回复“连接正常”四个字。' }],
        },
        {
          headers: {
            Authorization: `Bearer ${credentials.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 15_000,
        },
      )
      const content = response.data?.choices?.[0]?.message?.content
      if (typeof content !== 'string' || !content.trim()) {
        throw new ApiError(502, 'DeepSeek 响应格式异常')
      }
      sendOk(res, {
        connected: true,
        model: credentials.model,
        preview: content.trim().slice(0, 60),
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (axios.isAxiosError(error)) {
        const status = error.response?.status
        throw new ApiError(502, status ? `DeepSeek 连接失败（HTTP ${status}）` : 'DeepSeek 连接超时或网络异常')
      }
      throw new ApiError(502, 'DeepSeek 连接失败')
    }
  }),
)

router.post(
  '/generate',
  generateLimiter,
  asyncRoute(async (req, res) => {
    const userId = currentUserId(req)
    const body = (req.body ?? {}) as Record<string, unknown>
    const input = parseDocumentInput(body.input)
    const credentials = getEffectiveCredentials(userId)
    const workflow = await ensureDefaultWorkflow(userId)
    if (!workflow.enabled) throw new ApiError(400, '工作流已停用，无法执行')
    if (!credentials.apiKey) throw new ApiError(503, 'DeepSeek 未配置 API Key，无法生成')

    const steps: ExecutionStep[] = createInitialSteps(workflow)
    const execution = buildExecution(workflow, input, steps, randomUUID())
    await createExecution(userId, execution)

    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders()

    const controller = new AbortController()
    let finished = false
    res.on('close', () => {
      if (!finished) controller.abort()
    })

    const writeEvent = (event: string, data: unknown): void => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      }
    }

    writeEvent('start', { executionId: execution.id, steps })

    try {
      startStep(steps, 'step-intake')
      finishStep(steps, 'step-intake')
      startStep(steps, 'step-prompt')
      writeEvent('step', { stepId: 'step-prompt', status: 'running' })
      finishStep(steps, 'step-prompt')
      startStep(steps, 'step-ai')
      writeEvent('step', { stepId: 'step-ai', status: 'running' })

      let content = ''
      for await (const delta of streamDeepSeek(input, controller.signal, credentials)) {
        content += delta
        writeEvent('delta', { content: delta })
      }
      if (controller.signal.aborted) {
        throw new ApiError(499, '用户已取消生成')
      }

      finishStep(steps, 'step-ai')
      finishStep(steps, 'step-document')
      writeEvent('step', { stepId: 'step-ai', status: 'success' })
      writeEvent('step', { stepId: 'step-document', status: 'success' })
      writeEvent('step', { stepId: 'step-confirm', status: 'running' })

      await updateExecution(userId, execution.id, {
        output: content,
        status: 'awaiting_confirmation',
        steps,
      })
      writeEvent('done', {
        executionId: execution.id,
        output: content,
        status: 'awaiting_confirmation',
      })
    } catch (error) {
      const message = error instanceof ApiError ? error.message : '生成失败，请稍后重试'
      const stepId = steps.find((step) => step.status === 'running')?.id ?? 'step-ai'
      finishStep(steps, stepId, message)
      await updateExecution(userId, execution.id, {
        status: 'failed',
        steps,
        error: message,
        finishedAt: new Date().toISOString(),
        duration: durationSince(execution.startedAt),
      }).catch(() => undefined)
      writeEvent('error', { executionId: execution.id, message })
    } finally {
      finished = true
      if (!res.writableEnded) res.end()
    }
  }),
)

export default router
