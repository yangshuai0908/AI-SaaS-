import { apiRequest } from './request'
import type { ApiResponse } from '@/types/api'
import type { ConfigStatus, DocumentInput, ExecutionStep, StepStatus } from '@/types/domain'

export function getAiStatus(): Promise<ConfigStatus> {
  return apiRequest<ConfigStatus>({ url: '/ai/status', method: 'GET' })
}

export interface AiTestResult {
  connected: boolean
  model: string
  preview: string
}

export function testAiConnection(): Promise<AiTestResult> {
  return apiRequest<AiTestResult>({ url: '/ai/test', method: 'POST', data: {} })
}

export interface GenerateStartPayload {
  executionId: string
  steps: ExecutionStep[]
}

export interface GenerateDonePayload {
  executionId: string
  output: string
  status: string
}

export interface GenerateCallbacks {
  onStart?: (payload: GenerateStartPayload) => void
  onDelta?: (content: string) => void
  onStep?: (stepId: string, status: StepStatus) => void
  onDone?: (payload: GenerateDonePayload) => void
  onError?: (message: string) => void
}

export interface GenerateOptions {
  workflowId?: string
  signal?: AbortSignal
}

function parseEvent(block: string, callbacks: GenerateCallbacks): { done?: GenerateDonePayload; error?: string } {
  let event = 'message'
  const dataLines: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
  }
  if (dataLines.length === 0) return {}
  const raw = dataLines.join('\n')
  if (raw === '[DONE]') return {}

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof payload !== 'object' || payload === null) return {}
  const value = payload as Record<string, unknown>

  if (event === 'start' && typeof value.executionId === 'string' && Array.isArray(value.steps)) {
    callbacks.onStart?.({
      executionId: value.executionId,
      steps: value.steps as ExecutionStep[],
    })
  } else if (event === 'delta' && typeof value.content === 'string') {
    callbacks.onDelta?.(value.content)
  } else if (event === 'step' && typeof value.stepId === 'string' && typeof value.status === 'string') {
    callbacks.onStep?.(value.stepId, value.status as StepStatus)
  } else if (event === 'done' && typeof value.executionId === 'string' && typeof value.output === 'string') {
    const done: GenerateDonePayload = {
      executionId: value.executionId,
      output: value.output,
      status: typeof value.status === 'string' ? value.status : 'awaiting_confirmation',
    }
    callbacks.onDone?.(done)
    return { done }
  } else if (event === 'error') {
    const message = typeof value.message === 'string' ? value.message : '生成失败'
    callbacks.onError?.(message)
    return { error: message }
  }
  return {}
}

export async function generateDocument(
  input: DocumentInput,
  callbacks: GenerateCallbacks,
  options: GenerateOptions = {},
): Promise<GenerateDonePayload> {
  const controller = new AbortController()
  let cancelledByUser = false
  let timedOut = false
  const onExternalAbort = (): void => {
    cancelledByUser = true
    controller.abort()
  }
  options.signal?.addEventListener('abort', onExternalAbort, { once: true })
  const timeoutId = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 200_000)

  try {
    const response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, workflowId: options.workflowId }),
      signal: controller.signal,
    })

    if (!response.ok) {
      let message = `生成请求失败（HTTP ${response.status}）`
      try {
        const payload = (await response.json()) as ApiResponse<unknown>
        if (payload.message) message = payload.message
      } catch {
        // 响应不是 JSON 时使用默认错误
      }
      throw new Error(message)
    }
    if (!response.body) throw new Error('浏览器不支持流式响应')

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let donePayload: GenerateDonePayload | undefined
    let streamError = ''

    const consume = (block: string): void => {
      if (!block.trim()) return
      const result = parseEvent(block.replace(/\r/g, ''), callbacks)
      if (result.done) donePayload = result.done
      if (result.error) streamError = result.error
    }

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        consume(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
    consume(buffer)

    if (streamError) throw new Error(streamError)
    if (cancelledByUser) throw new Error('已取消生成')
    if (timedOut) throw new Error('生成超时，请稍后重试')
    if (!donePayload) throw new Error('生成流意外结束，请重试')
    return donePayload
  } finally {
    window.clearTimeout(timeoutId)
    options.signal?.removeEventListener('abort', onExternalAbort)
  }
}
