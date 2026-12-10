import { Router, type Request } from 'express'
import { getCredentialStatus, saveUserCredentials } from '../services/userCredentials.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'

const router = Router()

function status(req: Request) {
  const credentials = getCredentialStatus(currentUserId(req))
  return {
    setup: { local: false, canConfigure: true, requiresToken: false },
    ...credentials,
  }
}

function readOptional(body: Record<string, unknown>, field: string, maxLength: number): string | undefined {
  const raw = body[field]
  if (raw === undefined || raw === null || raw === '') return undefined
  if (typeof raw !== 'string') throw new ApiError(400, `${field} 格式错误`)
  const value = raw.trim()
  if (!value) return undefined
  if (value.length > maxLength) throw new ApiError(400, `${field} 不能超过 ${maxLength} 字符`)
  if (/[\r\n]/.test(value)) throw new ApiError(400, `${field} 不能包含换行`)
  return value
}

function readUrl(body: Record<string, unknown>, field: string): string | undefined {
  const value = readOptional(body, field, 500)
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('invalid protocol')
    return value
  } catch {
    throw new ApiError(400, `${field} 必须是有效的 http/https 地址`)
  }
}

router.get('/status', (req, res) => {
  sendOk(res, status(req))
})

router.post(
  '/credentials',
  asyncRoute(async (req, res) => {
    const userId = currentUserId(req)
    const body = (req.body ?? {}) as Record<string, unknown>
    saveUserCredentials(userId, {
      apiKey: readOptional(body, 'deepseekApiKey', 200),
      baseUrl: readUrl(body, 'deepseekBaseUrl'),
      model: readOptional(body, 'deepseekModel', 100),
      webhookUrl: readUrl(body, 'feishuWebhookUrl'),
      webhookSecret: readOptional(body, 'feishuWebhookSecret', 200),
      botName: readOptional(body, 'feishuBotName', 80),
    })
    sendOk(res, status(req), '配置已保存，仅对当前账号生效')
  }),
)

export default router
