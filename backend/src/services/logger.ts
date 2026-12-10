import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import path from 'node:path'
import type { NextFunction, Request, Response } from 'express'

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'))
const LOG_DIR = path.join(DATA_DIR, 'logs')
const LOG_FILE = path.join(LOG_DIR, 'app.log')
mkdirSync(LOG_DIR, { recursive: true })
const MAX_LOG_BYTES = 1_000_000
const SENSITIVE_KEYS = /token|password|secret|apikey|webhook|authorization|cookie/i

function rotateIfNeeded(): void {
  if (!existsSync(LOG_FILE)) return
  if (statSync(LOG_FILE).size < MAX_LOG_BYTES) return
  renameSync(LOG_FILE, path.join(LOG_DIR, `app.${Date.now()}.log`))
}

function sanitize(fields: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (SENSITIVE_KEYS.test(key)) {
      result[key] = '[REDACTED]'
      continue
    }
    if (typeof value === 'string' && value.length > 300) {
      result[key] = `${value.slice(0, 300)}…`
      continue
    }
    result[key] = value
  }
  return result
}

export function log(level: 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}): void {
  try {
    rotateIfNeeded()
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      event,
      ...sanitize(fields),
    })
    appendFileSync(LOG_FILE, `${line}\n`, 'utf8')
  } catch {
    // 日志失败不能影响主流程
  }
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now()
  res.on('finish', () => {
    log('info', 'http_request', {
      requestId: req.requestId,
      userId: req.user?.id ?? null,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    })
  })
  next()
}
