import { getDb } from './database.js'
import type { Execution } from '../types/domain.js'

interface ExecutionRow {
  id: string
  user_id: string
  workflow_id: string
  workflow_name: string
  input: string
  output: string
  status: string
  started_at: string
  finished_at: string | null
  duration: number | null
  steps: string
  push_result: string | null
  error: string | null
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

function toExecution(row: ExecutionRow): Execution {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    workflowName: row.workflow_name,
    input: parseJson(row.input, {} as Execution['input']),
    output: row.output,
    status: row.status as Execution['status'],
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    duration: row.duration,
    steps: parseJson(row.steps, [] as Execution['steps']),
    pushResult: row.push_result ? parseJson(row.push_result, null) : null,
    error: row.error,
  }
}

export async function listExecutions(userId: string): Promise<Execution[]> {
  const rows = getDb()
    .prepare('SELECT * FROM executions WHERE user_id = ? ORDER BY started_at DESC')
    .all(userId) as ExecutionRow[]
  return rows.map(toExecution)
}

export async function getExecution(userId: string, id: string): Promise<Execution | null> {
  const row = getDb()
    .prepare('SELECT * FROM executions WHERE user_id = ? AND id = ?')
    .get(userId, id) as ExecutionRow | undefined
  return row ? toExecution(row) : null
}

export async function createExecution(userId: string, execution: Execution): Promise<Execution> {
  getDb()
    .prepare(`
      INSERT INTO executions (
        id, user_id, workflow_id, workflow_name, input, output, status,
        started_at, finished_at, duration, steps, push_result, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      execution.id,
      userId,
      execution.workflowId,
      execution.workflowName,
      JSON.stringify(execution.input),
      execution.output,
      execution.status,
      execution.startedAt,
      execution.finishedAt,
      execution.duration,
      JSON.stringify(execution.steps),
      execution.pushResult ? JSON.stringify(execution.pushResult) : null,
      execution.error,
    )
  return execution
}

export async function updateExecution(
  userId: string,
  id: string,
  patch: Partial<Execution>,
): Promise<Execution | null> {
  const existing = await getExecution(userId, id)
  if (!existing) return null
  const merged: Execution = { ...existing, ...patch, id }
  getDb()
    .prepare(`
      UPDATE executions
      SET workflow_id = ?, workflow_name = ?, input = ?, output = ?, status = ?,
          started_at = ?, finished_at = ?, duration = ?, steps = ?, push_result = ?, error = ?
      WHERE user_id = ? AND id = ?
    `)
    .run(
      merged.workflowId,
      merged.workflowName,
      JSON.stringify(merged.input),
      merged.output,
      merged.status,
      merged.startedAt,
      merged.finishedAt,
      merged.duration,
      JSON.stringify(merged.steps),
      merged.pushResult ? JSON.stringify(merged.pushResult) : null,
      merged.error,
      userId,
      id,
    )
  return merged
}
