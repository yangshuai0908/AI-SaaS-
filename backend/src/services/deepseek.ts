import axios from 'axios'
import { config } from '../config/index.js'
import { ApiError } from '../types/api.js'
import type { DocumentInput } from '../types/domain.js'
import type { DeepseekView } from '../utils/serviceStatus.js'

interface StreamChoice {
  delta?: { content?: string }
}

interface StreamPayload {
  error?: { message?: string }
  choices?: StreamChoice[]
}

export function buildPrompt(input: DocumentInput): string {
  return [
    '你是一名严谨的中文公文写作助手，熟悉通知、报告、请示、会议纪要等公文规范。',
    '任务：根据下方资料撰写一篇结构完整、措辞规范的公文正文。',
    '要求：',
    '1. 只使用给定资料中的事实，不得编造数据、时间、人物、单位或结论。',
    '2. 资料中缺少的必要信息，用【待补充：信息名称】明确标注，不要自行补写。',
    '3. 语言风格符合指定受众与语气，层次清晰，包含标题、主送对象（如适用）、正文与落款位置。',
    '4. 直接输出公文正文，不要解释写作思路，不要包含 Markdown 代码块标记。',
    '',
    `公文类型：${input.docType}`,
    `标题/主题：${input.title}`,
    `背景资料：${input.background || '未提供'}`,
    `核心要点：${input.keyPoints || '未提供'}`,
    `目标读者：${input.audience || '未提供'}`,
    `语气风格：${input.tone || '正式、简洁'}`,
    `字数要求：约 ${input.wordCount} 字`,
  ].join('\n')
}

export async function* streamDeepSeek(
  input: DocumentInput,
  signal: AbortSignal,
  credentials: DeepseekView,
): AsyncGenerator<string> {
  if (!credentials.apiKey) {
    throw new ApiError(503, 'DeepSeek 未配置 API Key')
  }

  let response: import('axios').AxiosResponse
  try {
    response = await axios.post(
      `${credentials.baseUrl.replace(/\/$/, '')}/chat/completions`,
      {
        model: credentials.model,
        stream: true,
        temperature: 0.7,
        messages: [
          { role: 'system', content: '你是专业的中文公文写作助手。' },
          { role: 'user', content: buildPrompt(input) },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${credentials.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        responseType: 'stream',
        signal,
        timeout: config.deepseek.timeoutMs,
      },
    )
  } catch (error) {
    if (signal.aborted) return
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      throw new ApiError(502, status ? `DeepSeek 请求失败（HTTP ${status}）` : 'DeepSeek 请求失败或超时')
    }
    throw new ApiError(502, 'DeepSeek 请求失败')
  }

  let buffer = ''
  try {
    for await (const rawChunk of response.data as AsyncIterable<Buffer>) {
      buffer += rawChunk.toString('utf8')
      let newlineIndex = buffer.indexOf('\n')
      while (newlineIndex >= 0) {
        const line = buffer.slice(0, newlineIndex).replace(/\r$/, '').trim()
        buffer = buffer.slice(newlineIndex + 1)
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim()
          if (payload === '[DONE]') return
          try {
            const parsed = JSON.parse(payload) as StreamPayload
            if (parsed.error?.message) {
              throw new ApiError(502, 'DeepSeek 返回错误，请稍后重试')
            }
            const content = parsed.choices?.[0]?.delta?.content
            if (typeof content === 'string' && content.length > 0) {
              yield content
            }
          } catch (error) {
            if (error instanceof ApiError) throw error
            // 忽略非 JSON 的心跳或空数据行
          }
        }
        newlineIndex = buffer.indexOf('\n')
      }
    }

    if (buffer.trim().startsWith('data:')) {
      const payload = buffer.trim().slice(5).trim()
      if (payload !== '[DONE]') {
        try {
          const parsed = JSON.parse(payload) as StreamPayload
          const content = parsed.choices?.[0]?.delta?.content
          if (typeof content === 'string' && content.length > 0) yield content
        } catch {
          // 忽略末尾不完整数据
        }
      }
    }
  } catch (error) {
    if (signal.aborted) return
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'DeepSeek 流式响应读取失败')
  }
}
