import type { Request } from 'express'
import { ApiError } from '../types/api.js'

export function currentUserId(req: Request): string {
  if (!req.user) throw new ApiError(401, '请先登录')
  return req.user.id
}
