import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'))
const MASTER_KEY_PATH = path.join(DATA_DIR, 'master.key')
let cachedMasterKey: Buffer | null = null

function getMasterKey(): Buffer {
  if (cachedMasterKey) return cachedMasterKey
  const fromEnv = process.env.MASTER_KEY?.trim()
  if (fromEnv) {
    cachedMasterKey = createHash('sha256').update(fromEnv).digest()
    return cachedMasterKey
  }

  mkdirSync(DATA_DIR, { recursive: true })
  try {
    cachedMasterKey = Buffer.from(readFileSync(MASTER_KEY_PATH, 'utf8').trim(), 'base64')
  } catch {
    cachedMasterKey = randomBytes(32)
    writeFileSync(MASTER_KEY_PATH, cachedMasterKey.toString('base64'), { mode: 0o600 })
  }
  return cachedMasterKey
}

export function encryptSecret(value: string): string {
  if (!value) return ''
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getMasterKey(), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join('.')
}

export function decryptSecret(value: string | null): string {
  if (!value) return ''
  const [ivPart, tagPart, dataPart] = value.split('.')
  if (!ivPart || !tagPart || !dataPart) return ''
  try {
    const decipher = createDecipheriv('aes-256-gcm', getMasterKey(), Buffer.from(ivPart, 'base64'))
    decipher.setAuthTag(Buffer.from(tagPart, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(dataPart, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algorithm, saltPart, hashPart] = stored.split('$')
  if (algorithm !== 'scrypt' || !saltPart || !hashPart) return false
  try {
    const expected = Buffer.from(hashPart, 'base64')
    const actual = scryptSync(password, Buffer.from(saltPart, 'base64'), expected.length)
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function randomSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}
