import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import dotenv from 'dotenv'
import { encryptSecret, hashPassword } from '../services/crypto.js'
import { log } from '../services/logger.js'
import type { AuthUser } from '../types/auth.js'

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'))
const DB_PATH = path.join(DATA_DIR, 'app.db')
export const BOOTSTRAP_USER_ID = 'usr-bootstrap'

mkdirSync(DATA_DIR, { recursive: true })

const db = new DatabaseSync(DB_PATH)

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credentials (
    user_id TEXT PRIMARY KEY,
    deepseek_api_key TEXT NOT NULL DEFAULT '',
    deepseek_base_url TEXT NOT NULL DEFAULT '',
    deepseek_model TEXT NOT NULL DEFAULT '',
    feishu_webhook_url TEXT NOT NULL DEFAULT '',
    feishu_webhook_secret TEXT NOT NULL DEFAULT '',
    feishu_bot_name TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workflows (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    enabled INTEGER NOT NULL,
    steps TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    workflow_id TEXT NOT NULL,
    workflow_name TEXT NOT NULL,
    input TEXT NOT NULL,
    output TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    duration INTEGER,
    steps TEXT NOT NULL,
    push_result TEXT,
    error TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_workflows_user ON workflows(user_id);
  CREATE INDEX IF NOT EXISTS idx_executions_user_started ON executions(user_id, started_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`)

export function getDb(): DatabaseSync {
  return db
}

function readJsonArray<T>(fileName: string): T[] {
  const filePath = path.join(DATA_DIR, fileName)
  if (!existsSync(filePath)) return []
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function count(table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number }
  return Number(row.total)
}

function migrateGlobalCredentials(): void {
  const existing = db.prepare('SELECT user_id FROM credentials WHERE user_id = ?').get(BOOTSTRAP_USER_ID)
  if (existing) return
  const envPath = path.resolve(process.cwd(), '.env')
  const values = existsSync(envPath) ? dotenv.parse(readFileSync(envPath)) : {}
  db.prepare(`
    INSERT INTO credentials (
      user_id, deepseek_api_key, deepseek_base_url, deepseek_model,
      feishu_webhook_url, feishu_webhook_secret, feishu_bot_name, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    BOOTSTRAP_USER_ID,
    encryptSecret(values.DEEPSEEK_API_KEY ?? ''),
    values.DEEPSEEK_BASE_URL ?? '',
    values.DEEPSEEK_MODEL ?? '',
    encryptSecret(values.FEISHU_WEBHOOK_URL ?? ''),
    encryptSecret(values.FEISHU_WEBHOOK_SECRET ?? ''),
    values.FEISHU_BOT_NAME ?? '',
    new Date().toISOString(),
  )
}

function ensureBootstrapUser(): void {
  if (count('users') > 0) return

  const email = process.env.BOOTSTRAP_EMAIL?.trim() || 'admin@example.com'
  const generated = !process.env.BOOTSTRAP_PASSWORD
  const password = process.env.BOOTSTRAP_PASSWORD || randomUUID().replace(/-/g, '').slice(0, 18)
  const createdAt = new Date().toISOString()

  db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    BOOTSTRAP_USER_ID,
    email,
    hashPassword(password),
    createdAt,
  )

  if (generated) {
    const credentialPath = path.join(DATA_DIR, 'bootstrap-credentials.json')
    writeFileSync(
      credentialPath,
      JSON.stringify({ email, password, note: '首次启动生成，请登录后尽快修改密码。' }, null, 2),
      { mode: 0o600 },
    )
    log('info', 'bootstrap_created', { email, credentialPath })
  }
}

function migrateLegacyData(): void {
  if (count('workflows') === 0) {
    const workflows = readJsonArray<Record<string, unknown>>('workflows.json')
    const insert = db.prepare(`
      INSERT INTO workflows (id, user_id, name, description, enabled, steps, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    for (const workflow of workflows) {
      insert.run(
        String(workflow.id ?? randomUUID()),
        BOOTSTRAP_USER_ID,
        String(workflow.name ?? '未命名工作流'),
        String(workflow.description ?? ''),
        workflow.enabled === false ? 0 : 1,
        JSON.stringify(workflow.steps ?? []),
        String(workflow.updatedAt ?? new Date().toISOString()),
      )
    }
  }

  if (count('executions') === 0) {
    const executions = readJsonArray<Record<string, unknown>>('executions.json')
    const insert = db.prepare(`
      INSERT INTO executions (
        id, user_id, workflow_id, workflow_name, input, output, status,
        started_at, finished_at, duration, steps, push_result, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    for (const execution of executions) {
      insert.run(
        String(execution.id ?? randomUUID()),
        BOOTSTRAP_USER_ID,
        String(execution.workflowId ?? ''),
        String(execution.workflowName ?? ''),
        JSON.stringify(execution.input ?? {}),
        String(execution.output ?? ''),
        String(execution.status ?? 'failed'),
        String(execution.startedAt ?? new Date().toISOString()),
        execution.finishedAt ? String(execution.finishedAt) : null,
        typeof execution.duration === 'number' ? execution.duration : null,
        JSON.stringify(execution.steps ?? []),
        execution.pushResult ? JSON.stringify(execution.pushResult) : null,
        execution.error ? String(execution.error) : null,
      )
    }
  }
}

ensureBootstrapUser()
migrateGlobalCredentials()
migrateLegacyData()

export function findUserByEmail(email: string): (AuthUser & { passwordHash: string }) | null {
  const row = db.prepare('SELECT id, email, password_hash, created_at FROM users WHERE email = ?').get(email.toLowerCase()) as
    | { id: string; email: string; password_hash: string; created_at: string }
    | undefined
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    passwordHash: row.password_hash,
  }
}

export function insertUser(email: string, passwordHash: string): AuthUser {
  const user: AuthUser = {
    id: randomUUID(),
    email: email.toLowerCase(),
    createdAt: new Date().toISOString(),
  }
  db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    user.id,
    user.email,
    passwordHash,
    user.createdAt,
  )
  return user
}

export function getDbStatus(): { ok: boolean; file: string } {
  try {
    db.prepare('SELECT 1 AS ok').get()
    return { ok: true, file: path.basename(DB_PATH) }
  } catch {
    return { ok: false, file: path.basename(DB_PATH) }
  }
}
