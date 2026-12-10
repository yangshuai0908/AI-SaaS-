import { ApiError } from '../types/api.js'
import type { DocumentInput, WorkflowInput, WorkflowStep } from '../types/domain.js'

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ApiError(400, '请求数据格式错误')
  }
  return value as Record<string, unknown>
}

function asString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new ApiError(400, `${field} 必须是字符串`)
  const trimmed = value.trim()
  if (!trimmed) throw new ApiError(400, `${field} 不能为空`)
  if (trimmed.length > maxLength) throw new ApiError(400, `${field} 不能超过 ${maxLength} 字符`)
  return trimmed
}

export function parseWorkflowInput(value: unknown): WorkflowInput {
  const raw = asRecord(value)
  const stepsValue = raw.steps
  if (!Array.isArray(stepsValue) || stepsValue.length === 0) {
    throw new ApiError(400, '至少配置一个工作流步骤')
  }
  const steps: WorkflowStep[] = stepsValue.map((item, index) => {
    const step = asRecord(item)
    const params: Record<string, string> = {}
    const rawParams = asRecord(step.params ?? {})
    for (const [key, paramValue] of Object.entries(rawParams)) {
      if (typeof paramValue === 'string') params[key] = paramValue
    }
    return {
      id: asString(step.id, `步骤 ${index + 1} id`, 80),
      name: asString(step.name, `步骤 ${index + 1} 名称`, 80),
      description: typeof step.description === 'string' ? step.description.slice(0, 300) : '',
      params,
    }
  })
  return {
    name: asString(raw.name, '工作流名称', 80),
    description: typeof raw.description === 'string' ? raw.description.slice(0, 500) : '',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    steps,
  }
}

export function parseDocumentInput(value: unknown): DocumentInput {
  const raw = asRecord(value)
  const wordCount = Number(raw.wordCount)
  if (!Number.isInteger(wordCount) || wordCount < 100 || wordCount > 10000) {
    throw new ApiError(400, '字数要求需为 100 到 10000 之间的整数')
  }
  return {
    docType: asString(raw.docType, '公文类型', 40),
    title: asString(raw.title, '标题/主题', 200),
    background: typeof raw.background === 'string' ? raw.background.slice(0, 5000) : '',
    keyPoints: typeof raw.keyPoints === 'string' ? raw.keyPoints.slice(0, 5000) : '',
    audience: typeof raw.audience === 'string' ? raw.audience.slice(0, 300) : '',
    tone: typeof raw.tone === 'string' ? raw.tone.slice(0, 100) : '',
    wordCount,
  }
}

export function parseMessageText(value: unknown): string {
  const text = asString(value, '消息内容', 20_000)
  return text
}
