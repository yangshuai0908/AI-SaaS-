import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

function escapeSqlString(value) {
  return value.replace(/'/g, "''")
}

function timestamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

const root = process.cwd()
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'backend', 'data'))
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backups'))
const dbPath = path.join(dataDir, 'app.db')

if (!existsSync(dbPath)) {
  console.error(`数据库不存在：${dbPath}`)
  process.exit(1)
}

mkdirSync(backupDir, { recursive: true })
const backupPath = path.join(backupDir, `app-${timestamp()}.db`)
const source = new DatabaseSync(dbPath, { readOnly: true })
try {
  source.exec(`VACUUM INTO '${escapeSqlString(backupPath)}'`)
} finally {
  source.close()
}

const keep = Number(process.env.BACKUP_KEEP || 7)
if (Number.isInteger(keep) && keep > 0) {
  const files = readdirSync(backupDir)
    .filter((name) => /^app-\d{8}-\d{6}\.db$/.test(name))
    .sort()
    .reverse()
  for (const name of files.slice(keep)) unlinkSync(path.join(backupDir, name))
}

console.log(`备份完成：${backupPath}`)
