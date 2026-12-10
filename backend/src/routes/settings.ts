import { timingSafeEqual } from 'node:crypto'
import { Router, type Request } from 'express'
import { applyCredentialPatch, config, type CredentialPatch } from '../config/index.js'
import {
  ENV_KEYS,
  maskSecret,
  validateEnvValue,
  writeEnvValues,
} from '../services/credentialStore.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { sendOk } from '../utils/response.js'

const router = Router()

interface SetupAccess {
  local: boolean
  canConfigure: boolean
  requiresToken: boolean
}

interface SettingsStatus {
  setup: SetupAccess
  deepseek: {
    configured: boolean
    apiKeyMasked: string
    baseUrl: string
    model: string
  }
  feishu: {
    configured: boolean
    webhookMasked: string
    secretConfigured: boolean
    botName: string
  }
}

function setupAccess(req: Request): SetupAccess {
  const rawIp = (req.ip ?? req.socket.remoteAddress ?? '').replace(/^::ffff:/, '')
  const local = rawIp === '127.0.0.1' || rawIp === '::1' || rawIp === 'localhost'
  const tokenConfigured = Boolean(config.adminSetupToken)
  return {
    local,
    canConfigure: local || tokenConfigured,
    requiresToken: !local,
  }
}

function status(req: Request): SettingsStatus {
  return {
    setup: setupAccess(req),
    deepseek: {
      configured: Boolean(config.deepseek.apiKey),
      apiKeyMasked: maskSecret(config.deepseek.apiKey, 4),
      baseUrl: config.deepseek.baseUrl,
      model: config.deepseek.model,
    },
    feishu: {
      configured: Boolean(config.feishu.webhookUrl),
      webhookMasked: maskSecret(config.feishu.webhookUrl, 6),
      secretConfigured: Boolean(config.feishu.webhookSecret),
      botName: config.feishu.botName,
    },
  }
}

function tokenMatches(provided: string): boolean {
  const expected = config.adminSetupToken
  if (!expected) return false
  const left = Buffer.from(provided)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

function readOptional(body: Record<string, unknown>, field: string, maxLength: number): string | undefined {
  const raw = body[field]
  if (raw === undefined || raw === null || raw === '') return undefined
  if (typeof raw !== 'string') throw new ApiError(400, `${field} 格式错误`)
  return validateEnvValue(raw, field, maxLength)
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
    const access = setupAccess(req)
    if (!access.canConfigure) {
      throw new ApiError(403, '公网部署需先在后端 .env 中配置 ADMIN_SETUP_TOKEN')
    }
    if (access.requiresToken) {
      const token = typeof (req.body as Record<string, unknown> | undefined)?.token === 'string'
        ? ((req.body as Record<string, unknown>).token as string)
        : ''
      if (!tokenMatches(token)) throw new ApiError(403, '管理令牌错误')
    }

    const body = (req.body ?? {}) as Record<string, unknown>
    const apiKey = readOptional(body, 'deepseekApiKey', 200)
    const baseUrl = readUrl(body, 'deepseekBaseUrl')
    const model = readOptional(body, 'deepseekModel', 100)
    const webhookUrl = readUrl(body, 'feishuWebhookUrl')
    const webhookSecret = readOptional(body, 'feishuWebhookSecret', 200)
    const botName = readOptional(body, 'feishuBotName', 80)

    const patch: CredentialPatch = {}
    const envValues: Record<string, string> = {}

    const put = (key: string, value: string | undefined, group: 'deepseek' | 'feishu', field: string): void => {
      if (!value) return
      patch[group] = { ...patch[group], [field]: value }
      envValues[key] = value
    }

    put(ENV_KEYS.deepseekApiKey, apiKey, 'deepseek', 'apiKey')
    put(ENV_KEYS.deepseekBaseUrl, baseUrl, 'deepseek', 'baseUrl')
    put(ENV_KEYS.deepseekModel, model, 'deepseek', 'model')
    put(ENV_KEYS.feishuWebhookUrl, webhookUrl, 'feishu', 'webhookUrl')
    put(ENV_KEYS.feishuWebhookSecret, webhookSecret, 'feishu', 'webhookSecret')
    put(ENV_KEYS.feishuBotName, botName, 'feishu', 'botName')

    if (Object.keys(envValues).length === 0) {
      throw new ApiError(400, '请至少填写一项需要保存的配置')
    }

    await writeEnvValues(envValues)
    applyCredentialPatch(patch)
    sendOk(res, status(req), '配置已保存到服务端')
  }),
)

export default router
