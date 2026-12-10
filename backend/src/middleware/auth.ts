import type { NextFunction, Request, Response } from 'express'
import { config } from '../config/index.js'
import { getUserBySession, readSessionToken } from '../services/session.js'
import { ApiError } from '../types/api.js'

export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  req.user = getUserBySession(readSessionToken(req.headers.cookie)) ?? undefined
  next()
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new ApiError(401, '请先登录'))
    return
  }
  next()
}

export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next()
    return
  }
  const origin = req.headers.origin
  if (!origin) {
    next()
    return
  }
  const forwarded = req.headers['x-forwarded-proto']
  const protocol = (typeof forwarded === 'string' ? forwarded.split(',')[0] : req.protocol).trim()
  const host = req.headers.host ?? ''
  const expected = `${protocol}://${host}`
  if (origin === expected || config.clientOrigins.includes(origin)) {
    next()
    return
  }
  next(new ApiError(403, '来源校验失败'))
}
