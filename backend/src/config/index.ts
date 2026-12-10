import path from 'node:path'
import dotenv from 'dotenv'

dotenv.config({ path: path.resolve(process.cwd(), '.env') })

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function listFromEnv(name: string, fallback: string[]): string[] {
  const raw = process.env[name]
  if (!raw) return fallback
  const values = raw.split(',').map((item) => item.trim()).filter(Boolean)
  return values.length > 0 ? values : fallback
}

export interface DeepseekConfig {
  apiKey: string
  baseUrl: string
  model: string
  timeoutMs: number
}

export interface FeishuConfig {
  webhookUrl: string
  webhookSecret: string
  botName: string
  timeoutMs: number
}

export interface AppConfig {
  port: number
  clientOrigins: string[]
  requestBodyLimit: string
  adminSetupToken: string
  deepseek: DeepseekConfig
  feishu: FeishuConfig
  isProduction: boolean
}

export const config: AppConfig = {
  port: numberFromEnv('PORT', 3001),
  clientOrigins: listFromEnv('CLIENT_ORIGINS', ['http://localhost:5173', 'http://localhost:4173']),
  requestBodyLimit: '1mb',
  adminSetupToken: process.env.ADMIN_SETUP_TOKEN?.trim() ?? '',
  deepseek: {
    apiKey: process.env.DEEPSEEK_API_KEY?.trim() ?? '',
    baseUrl: process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com/v1',
    model: process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat',
    timeoutMs: 180_000,
  },
  feishu: {
    webhookUrl: process.env.FEISHU_WEBHOOK_URL?.trim() ?? '',
    webhookSecret: process.env.FEISHU_WEBHOOK_SECRET?.trim() ?? '',
    botName: process.env.FEISHU_BOT_NAME?.trim() || 'AI 公文助手',
    timeoutMs: 30_000,
  },
  isProduction: process.env.NODE_ENV === 'production',
}

export interface CredentialPatch {
  deepseek?: Partial<Pick<DeepseekConfig, 'apiKey' | 'baseUrl' | 'model'>>
  feishu?: Partial<Pick<FeishuConfig, 'webhookUrl' | 'webhookSecret' | 'botName'>>
}

export function applyCredentialPatch(patch: CredentialPatch): void {
  if (patch.deepseek) {
    Object.assign(config.deepseek, patch.deepseek)
  }
  if (patch.feishu) {
    Object.assign(config.feishu, patch.feishu)
  }
}
