import { randomUUID } from 'node:crypto'
import { getDb } from './database.js'
import type { Workflow, WorkflowInput } from '../types/domain.js'

export const PRESET_WORKFLOW_ID = 'wf-official-doc-feishu'

interface WorkflowRow {
  id: string
  user_id: string
  name: string
  description: string
  enabled: number
  steps: string
  updated_at: string
}

function toWorkflow(row: WorkflowRow): Workflow {
  let steps: Workflow['steps'] = []
  try {
    steps = JSON.parse(row.steps) as Workflow['steps']
  } catch {
    steps = []
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    enabled: row.enabled === 1,
    steps,
    updatedAt: row.updated_at,
  }
}

export async function listWorkflows(userId: string): Promise<Workflow[]> {
  const rows = getDb()
    .prepare('SELECT * FROM workflows WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId) as WorkflowRow[]
  return rows.map(toWorkflow)
}

export async function getWorkflow(userId: string, id: string): Promise<Workflow | null> {
  const row = getDb()
    .prepare('SELECT * FROM workflows WHERE user_id = ? AND id = ?')
    .get(userId, id) as WorkflowRow | undefined
  return row ? toWorkflow(row) : null
}

export async function createWorkflow(userId: string, input: WorkflowInput): Promise<Workflow> {
  const workflow: Workflow = {
    ...input,
    id: randomUUID(),
    updatedAt: new Date().toISOString(),
  }
  getDb()
    .prepare(`
      INSERT INTO workflows (id, user_id, name, description, enabled, steps, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      workflow.id,
      userId,
      workflow.name,
      workflow.description,
      workflow.enabled ? 1 : 0,
      JSON.stringify(workflow.steps),
      workflow.updatedAt,
    )
  return workflow
}

export async function updateWorkflow(userId: string, id: string, input: WorkflowInput): Promise<Workflow | null> {
  const existing = await getWorkflow(userId, id)
  if (!existing) return null
  const workflow: Workflow = { ...input, id, updatedAt: new Date().toISOString() }
  getDb()
    .prepare(`
      UPDATE workflows
      SET name = ?, description = ?, enabled = ?, steps = ?, updated_at = ?
      WHERE user_id = ? AND id = ?
    `)
    .run(
      workflow.name,
      workflow.description,
      workflow.enabled ? 1 : 0,
      JSON.stringify(workflow.steps),
      workflow.updatedAt,
      userId,
      id,
    )
  return workflow
}

export async function deleteWorkflow(userId: string, id: string): Promise<boolean> {
  const result = getDb()
    .prepare('DELETE FROM workflows WHERE user_id = ? AND id = ?')
    .run(userId, id)
  return result.changes > 0
}

export async function findDefaultWorkflow(userId: string): Promise<Workflow | null> {
  const rows = await listWorkflows(userId)
  return rows.find((workflow) => workflow.id === PRESET_WORKFLOW_ID && workflow.enabled) ??
    rows.find((workflow) => workflow.enabled) ??
    null
}

export async function ensureDefaultWorkflow(userId: string): Promise<Workflow> {
  const existing = await findDefaultWorkflow(userId)
  if (existing) return existing
  return createWorkflow(userId, {
    name: 'AI 公文生成与飞书推送',
    description: '收集公文需求，使用 DeepSeek 流式生成正文，人工确认后推送到飞书群。',
    enabled: true,
    steps: [
      { id: 'step-intake', name: '接收任务', description: '收集公文需求', params: {} },
      { id: 'step-prompt', name: '整理提示词', description: '构造生成提示词', params: {} },
      { id: 'step-ai', name: '调用 DeepSeek', description: '流式生成公文', params: {} },
      { id: 'step-document', name: '生成文档', description: '人工编辑校对', params: {} },
      { id: 'step-confirm', name: '等待人工确认', description: '确认后才推送', params: {} },
      { id: 'step-push', name: '推送飞书', description: '群机器人 Webhook 推送', params: {} },
    ],
  })
}
