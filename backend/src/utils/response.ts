import type { Response } from 'express'
import type { ApiSuccess } from '../types/api.js'

export function sendOk<T>(res: Response, data: T, message = 'ok'): void {
  const body: ApiSuccess<T> = { code: 0, message, data }
  res.status(200).json(body)
}
