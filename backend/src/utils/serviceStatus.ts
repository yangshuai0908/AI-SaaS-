import type { ConfigStatus } from '../types/domain.js'

export interface DeepseekView {
  apiKey: string
  baseUrl: string
  model: string
}

export interface FeishuView {
  webhookUrl: string
  webhookSecret: string
  botName: string
}

export function deepseekStatus(value: DeepseekView): ConfigStatus {
  return {
    configured: Boolean(value.apiKey),
    label: 'DeepSeek',
    detail: value.apiKey ? `模型 ${value.model} · API Key 已配置` : '未配置 DEEPSEEK_API_KEY',
  }
}

export function feishuStatus(value: FeishuView): ConfigStatus {
  return {
    configured: Boolean(value.webhookUrl),
    label: value.botName,
    detail: value.webhookUrl
      ? `群机器人 Webhook 已配置 · 签名${value.webhookSecret ? '已启用' : '未启用'}`
      : '未配置 FEISHU_WEBHOOK_URL',
  }
}
