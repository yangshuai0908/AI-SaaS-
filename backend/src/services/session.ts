import { randomUUID } from 'node:crypto'
import type { Response } from 'express'
import { getDb } from '../storage/database.js'
import type { AuthUser } from '../types/auth.js'
import { hashToken, randomSessionToken } from './crypto.js'

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60
const COOKIE_NAME = 'workflow_sid'

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  if (!header) return result
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const key = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (key) result[key] = decodeURIComponent(value)
  }
  return result
}

export function readSessionToken(cookieHeader: string | undefined): string {
  return parseCookies(cookieHeader)[COOKIE_NAME] ?? ''
}

export function createSession(res: Response, userId: string): void {
  const token = randomSessionToken()
  const now = Date.now()
  const expiresAt = now + SESSION_TTL_SECONDS * 1000
  getDb()
    .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(hashToken(token), userId, expiresAt, new Date(now).toISOString())

  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`,
  )
}

export function deleteSession(token: string): void {
  if (!token) return
  getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
}

export function deleteSessionsForUser(userId: string): void {
  getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

export function clearSessionCookie(res: Response): void {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
}

export function getUserBySession(token: string): AuthUser | null {
  if (!token) return null
  const row = getDb()
    .prepare(`
      SELECT u.id, u.email, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `)
    .get(hashToken(token), Date.now()) as { id: string; email: string; created_at: string } | undefined
  if (!row) return null
  return { id: row.id, email: row.email, createdAt: row.created_at }
}

export function purgeExpiredSessions(): void {
  getDb().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
}

export function newUserId(): string {
  return randomUUID()
}
