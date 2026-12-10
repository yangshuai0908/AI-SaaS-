import { config } from '../config/index.js'
import type { ConfigStatus } from '../types/domain.js'

export function deepseekStatus(): ConfigStatus {
  return {
    configured: Boolean(config.deepseek.apiKey),
    label: 'DeepSeek',
    detail: config.deepseek.apiKey
      ? `模型 ${config.deepseek.model} · API Key 已配置`
      : '未配置 DEEPSEEK_API_KEY',
  }
}

export function feishuStatus(): ConfigStatus {
  return {
    configured: Boolean(config.feishu.webhookUrl),
    label: config.feishu.botName,
    detail: config.feishu.webhookUrl
      ? `群机器人 Webhook 已配置 · 签名${config.feishu.webhookSecret ? '已启用' : '未启用'}`
      : '未配置 FEISHU_WEBHOOK_URL',
  }
}
