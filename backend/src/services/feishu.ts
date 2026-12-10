import { createHmac } from 'node:crypto'
import axios from 'axios'
import { config } from '../config/index.js'
import { ApiError } from '../types/api.js'
import type { PushResult } from '../types/domain.js'
import type { FeishuView } from '../utils/serviceStatus.js'

interface FeishuResponse {
  code?: number
  msg?: string
  StatusCode?: number
  StatusMessage?: string
}

export interface FeishuDocument {
  docType: string
  title: string
  executionId: string
}

export function computeFeishuSign(timestamp: string, secret: string): string {
  const stringToSign = `${timestamp}\n${secret}`
  return createHmac('sha256', stringToSign).update('').digest('base64')
}

function signedWebhook(credentials: FeishuView): string {
  const raw = credentials.webhookUrl
  if (!raw) throw new ApiError(503, '飞书 Webhook 未配置')
  try {
    const url = new URL(raw)
    if (!credentials.webhookSecret) return url.toString()
    const timestamp = String(Math.floor(Date.now() / 1000))
    url.searchParams.set('timestamp', timestamp)
    url.searchParams.set('sign', computeFeishuSign(timestamp, credentials.webhookSecret))
    return url.toString()
  } catch {
    throw new ApiError(500, '飞书 Webhook URL 格式无效')
  }
}

function buildDocumentPayload(document: FeishuDocument, content: string): Record<string, unknown> {
  return {
    msg_type: 'post',
    content: {
      post: {
        zh_cn: {
          title: `【${document.docType}】${document.title}`,
          content: [
            [{ tag: 'text', text: `执行编号：${document.executionId}` }],
            [{ tag: 'text', text: content }],
          ],
        },
      },
    },
  }
}

async function postFeishu(payload: Record<string, unknown>, credentials: FeishuView): Promise<PushResult> {
  const target = credentials.botName || '飞书群机器人'
  try {
    const response = await axios.post<FeishuResponse>(signedWebhook(credentials), payload, {
      timeout: config.feishu.timeoutMs,
      headers: { 'Content-Type': 'application/json' },
    })
    const data = response.data
    const code = data.code ?? data.StatusCode
    const message = data.msg ?? data.StatusMessage ?? ''
    if (code === undefined || code !== 0) {
      return {
        success: false,
        message: `飞书返回业务错误${code === undefined ? '' : `（code=${code}）`}：${message.slice(0, 200) || '未知错误'}`,
        target,
        pushedAt: new Date().toISOString(),
        response: { code: code ?? null, message: message.slice(0, 200) },
      }
    }
    return {
      success: true,
      message: '飞书群消息推送成功',
      target,
      pushedAt: new Date().toISOString(),
      response: { code, message: message.slice(0, 200) },
    }
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      const code = error.code ?? ''
      const networkMessage =
        code === 'ECONNABORTED' || code === 'ETIMEDOUT'
          ? '飞书请求超时，请稍后重试'
          : code === 'ENOTFOUND' || code === 'EAI_AGAIN'
            ? '无法解析飞书域名，请检查网络后重试'
            : code === 'ECONNRESET'
              ? '飞书连接被重置，请稍后重试'
              : '飞书网络连接失败，请稍后重试'
      return {
        success: false,
        message: status ? `飞书请求失败（HTTP ${status}）` : networkMessage,
        target,
        pushedAt: new Date().toISOString(),
        response: { status: status ?? null, code: code || null },
      }
    }
    if (error instanceof ApiError) {
      return {
        success: false,
        message: error.message,
        target,
        pushedAt: new Date().toISOString(),
        response: null,
      }
    }
    return {
      success: false,
      message: '飞书推送失败',
      target,
      pushedAt: new Date().toISOString(),
      response: null,
    }
  }
}

export function validateMessage(content: string): string {
  const text = content.trim()
  if (!text) throw new ApiError(400, '推送内容不能为空')
  if (text.length > 20_000) throw new ApiError(400, '推送内容不能超过 20000 字符')
  return text
}

export function sendTextMessage(content: string, credentials: FeishuView): Promise<PushResult> {
  const text = validateMessage(content)
  return postFeishu({ msg_type: 'text', content: { text } }, credentials)
}

export function sendDocumentMessage(
  document: FeishuDocument,
  content: string,
  credentials: FeishuView,
): Promise<PushResult> {
  const text = validateMessage(content)
  return postFeishu(buildDocumentPayload(document, text), credentials)
}
