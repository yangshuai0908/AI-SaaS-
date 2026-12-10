import { apiRequest } from './request'

export interface SetupAccess {
  local: boolean
  canConfigure: boolean
  requiresToken: boolean
}

export interface SettingsStatus {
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

export interface CredentialInput {
  token?: string
  deepseekApiKey?: string
  deepseekBaseUrl?: string
  deepseekModel?: string
  feishuWebhookUrl?: string
  feishuWebhookSecret?: string
  feishuBotName?: string
}

export function getSettingsStatus(): Promise<SettingsStatus> {
  return apiRequest<SettingsStatus>({ url: '/settings/status', method: 'GET' })
}

export function saveCredentials(input: CredentialInput): Promise<SettingsStatus> {
  return apiRequest<SettingsStatus>({ url: '/settings/credentials', method: 'POST', data: input })
}
