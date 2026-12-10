import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { hashPassword, verifyPassword } from '../services/crypto.js'
import { log } from '../services/logger.js'
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  deleteSessionsForUser,
  readSessionToken,
} from '../services/session.js'
import {
  findUserByEmail,
  getDb,
  insertUser,
} from '../storage/database.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { sendOk } from '../utils/response.js'

const router = Router()

function parseCredentials(value: unknown): { email: string; password: string } {
  const body = (value ?? {}) as Record<string, unknown>
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, '邮箱格式错误')
  if (password.length < 8 || password.length > 128) throw new ApiError(400, '密码长度需为 8 到 128 字符')
  return { email, password }
}

router.post(
  '/register',
  asyncRoute(async (req, res) => {
    const { email, password } = parseCredentials(req.body)
    if (findUserByEmail(email)) throw new ApiError(409, '该邮箱已注册')
    const user = insertUser(email, hashPassword(password))
    deleteSession(readSessionToken(req.headers.cookie))
    createSession(res, user.id)
    log('info', 'user_registered', { userId: user.id, email })
    sendOk(res, user, '注册成功')
  }),
)

router.post(
  '/login',
  asyncRoute(async (req, res) => {
    const { email, password } = parseCredentials(req.body)
    const user = findUserByEmail(email)
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new ApiError(401, '邮箱或密码错误')
    }
    deleteSession(readSessionToken(req.headers.cookie))
    createSession(res, user.id)
    log('info', 'user_logged_in', { userId: user.id, email })
    sendOk(res, { id: user.id, email: user.email, createdAt: user.createdAt }, '登录成功')
  }),
)

router.post('/logout', (req, res) => {
  deleteSession(readSessionToken(req.headers.cookie))
  clearSessionCookie(res)
  sendOk(res, { loggedOut: true }, '已退出登录')
})

router.get('/session', (req, res) => {
  sendOk(res, { user: req.user ?? null })
})

router.get('/me', requireAuth, (req, res) => {
  sendOk(res, req.user)
})

router.post(
  '/password',
  requireAuth,
  asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const nextPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    if (nextPassword.length < 8 || nextPassword.length > 128) {
      throw new ApiError(400, '新密码长度需为 8 到 128 字符')
    }
    const row = getDb()
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user?.id ?? '') as { password_hash: string } | undefined
    if (!row || !verifyPassword(current, row.password_hash)) throw new ApiError(400, '当前密码错误')
    getDb()
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(hashPassword(nextPassword), req.user?.id)
    deleteSessionsForUser(req.user?.id ?? '')
    clearSessionCookie(res)
    log('info', 'password_changed', { userId: req.user?.id })
    sendOk(res, { changed: true }, '密码已修改，请重新登录')
  }),
)

export default router
