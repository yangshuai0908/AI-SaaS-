import { readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ApiError } from '../types/api.js'

const ENV_PATH = path.resolve(process.cwd(), '.env')

export const ENV_KEYS = {
  deepseekApiKey: 'DEEPSEEK_API_KEY',
  deepseekBaseUrl: 'DEEPSEEK_BASE_URL',
  deepseekModel: 'DEEPSEEK_MODEL',
  feishuWebhookUrl: 'FEISHU_WEBHOOK_URL',
  feishuWebhookSecret: 'FEISHU_WEBHOOK_SECRET',
  feishuBotName: 'FEISHU_BOT_NAME',
} as const

function quoteEnvValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function validateEnvValue(value: string, field: string, maxLength: number): string {
  const trimmed = value.trim()
  if (!trimmed) throw new ApiError(400, `${field} 不能为空`)
  if (trimmed.length > maxLength) throw new ApiError(400, `${field} 不能超过 ${maxLength} 字符`)
  if (/[\r\n]/.test(trimmed)) throw new ApiError(400, `${field} 不能包含换行`)
  return trimmed
}

export function maskSecret(value: string, visibleTail = 4): string {
  if (!value) return ''
  if (value.length <= visibleTail) return '*'.repeat(value.length)
  return `${'*'.repeat(Math.min(value.length - visibleTail, 16))}${value.slice(-visibleTail)}`
}

export async function writeEnvValues(values: Record<string, string>): Promise<void> {
  const keys = Object.keys(values)
  if (keys.length === 0) return

  let raw = ''
  try {
    raw = await readFile(ENV_PATH, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const remaining = new Set(keys)
  const lines = raw.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*(?:#\s*)?([A-Z][A-Z0-9_]*)\s*=/)
    const key = match?.[1]
    if (key && remaining.has(key)) {
      remaining.delete(key)
      return `${key}=${quoteEnvValue(values[key])}`
    }
    return line
  })

  for (const key of remaining) {
    if (lines[lines.length - 1] !== '') lines.push('')
    lines.push(`${key}=${quoteEnvValue(values[key])}`)
  }

  const temporary = `${ENV_PATH}.${process.pid}.tmp`
  await writeFile(temporary, lines.join('\n'), 'utf8')
  await rename(temporary, ENV_PATH)
}
