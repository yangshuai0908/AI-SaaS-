import { config } from '../config/index.js'
import { decryptSecret, encryptSecret } from './crypto.js'
import { maskSecret } from './credentialStore.js'
import { getDb, BOOTSTRAP_USER_ID } from '../storage/database.js'

export interface EffectiveCredentials {
  apiKey: string
  baseUrl: string
  model: string
  webhookUrl: string
  webhookSecret: string
  botName: string
}

export interface CredentialPatch {
  apiKey?: string
  baseUrl?: string
  model?: string
  webhookUrl?: string
  webhookSecret?: string
  botName?: string
}

interface CredentialRow {
  deepseek_api_key: string
  deepseek_base_url: string
  deepseek_model: string
  feishu_webhook_url: string
  feishu_webhook_secret: string
  feishu_bot_name: string
}

function readRow(userId: string): CredentialRow | null {
  const row = getDb()
    .prepare(`
      SELECT deepseek_api_key, deepseek_base_url, deepseek_model,
             feishu_webhook_url, feishu_webhook_secret, feishu_bot_name
      FROM credentials WHERE user_id = ?
    `)
    .get(userId) as CredentialRow | undefined
  return row ?? null
}

export function getEffectiveCredentials(userId: string): EffectiveCredentials {
  const row = readRow(userId)
  const legacyFallback = userId === BOOTSTRAP_USER_ID
  return {
    apiKey: decryptSecret(row?.deepseek_api_key ?? null) || (legacyFallback ? config.deepseek.apiKey : ''),
    baseUrl: row?.deepseek_base_url || (legacyFallback ? config.deepseek.baseUrl : 'https://api.deepseek.com/v1'),
    model: row?.deepseek_model || (legacyFallback ? config.deepseek.model : 'deepseek-chat'),
    webhookUrl: decryptSecret(row?.feishu_webhook_url ?? null) || (legacyFallback ? config.feishu.webhookUrl : ''),
    webhookSecret: decryptSecret(row?.feishu_webhook_secret ?? null) || (legacyFallback ? config.feishu.webhookSecret : ''),
    botName: row?.feishu_bot_name || (legacyFallback ? config.feishu.botName : 'AI 公文助手'),
  }
}

export function saveUserCredentials(userId: string, patch: CredentialPatch): void {
  const row = readRow(userId)
  const current = getEffectiveCredentials(userId)
  const next: EffectiveCredentials = {
    apiKey: patch.apiKey ?? current.apiKey,
    baseUrl: patch.baseUrl ?? current.baseUrl,
    model: patch.model ?? current.model,
    webhookUrl: patch.webhookUrl ?? current.webhookUrl,
    webhookSecret: patch.webhookSecret ?? current.webhookSecret,
    botName: patch.botName ?? current.botName,
  }
  void row

  getDb()
    .prepare(`
      INSERT INTO credentials (
        user_id, deepseek_api_key, deepseek_base_url, deepseek_model,
        feishu_webhook_url, feishu_webhook_secret, feishu_bot_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        deepseek_api_key = excluded.deepseek_api_key,
        deepseek_base_url = excluded.deepseek_base_url,
        deepseek_model = excluded.deepseek_model,
        feishu_webhook_url = excluded.feishu_webhook_url,
        feishu_webhook_secret = excluded.feishu_webhook_secret,
        feishu_bot_name = excluded.feishu_bot_name,
        updated_at = excluded.updated_at
    `)
    .run(
      userId,
      encryptSecret(next.apiKey),
      next.baseUrl,
      next.model,
      encryptSecret(next.webhookUrl),
      encryptSecret(next.webhookSecret),
      next.botName,
      new Date().toISOString(),
    )
}

export function getCredentialStatus(userId: string): {
  deepseek: { configured: boolean; apiKeyMasked: string; baseUrl: string; model: string }
  feishu: { configured: boolean; webhookMasked: string; secretConfigured: boolean; botName: string }
} {
  const value = getEffectiveCredentials(userId)
  return {
    deepseek: {
      configured: Boolean(value.apiKey),
      apiKeyMasked: maskSecret(value.apiKey, 4),
      baseUrl: value.baseUrl,
      model: value.model,
    },
    feishu: {
      configured: Boolean(value.webhookUrl),
      webhookMasked: maskSecret(value.webhookUrl, 6),
      secretConfigured: Boolean(value.webhookSecret),
      botName: value.botName,
    },
  }
}
