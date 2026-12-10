import { randomUUID } from 'node:crypto'
import { JsonStore } from './jsonStore.js'
import type { Workflow, WorkflowInput } from '../types/domain.js'

export const PRESET_WORKFLOW_ID = 'wf-official-doc-feishu'

function presetWorkflow(): Workflow {
  return {
    id: PRESET_WORKFLOW_ID,
    name: 'AI 公文生成与飞书推送',
    description: '收集公文需求，使用 DeepSeek 流式生成正文，人工确认后推送到飞书群。',
    enabled: true,
    updatedAt: new Date().toISOString(),
    steps: [
      { id: 'step-intake', name: '接收任务', description: '收集公文类型、主题与背景资料', params: {} },
      { id: 'step-prompt', name: '整理提示词', description: '按公文规范构造 Prompt', params: {} },
      { id: 'step-ai', name: '调用 DeepSeek', description: '流式生成公文初稿', params: { model: 'DEEPSEEK_MODEL' } },
      { id: 'step-document', name: '生成文档', description: '人工编辑与校对正文', params: {} },
      { id: 'step-confirm', name: '等待人工确认', description: '确认后才允许推送', params: {} },
      { id: 'step-push', name: '推送飞书', description: '通过群机器人 Webhook 发送', params: { channel: 'FEISHU_WEBHOOK' } },
    ],
  }
}

const store = new JsonStore<Workflow[]>('workflows.json', () => [presetWorkflow()])

export async function listWorkflows(): Promise<Workflow[]> {
  const workflows = await store.read()
  return workflows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getWorkflow(id: string): Promise<Workflow | null> {
  const workflows = await store.read()
  return workflows.find((workflow) => workflow.id === id) ?? null
}

export async function createWorkflow(input: WorkflowInput): Promise<Workflow> {
  return store.update((workflows) => {
    const workflow: Workflow = {
      ...input,
      id: randomUUID(),
      updatedAt: new Date().toISOString(),
    }
    workflows.push(workflow)
    return workflow
  })
}

export async function updateWorkflow(id: string, input: WorkflowInput): Promise<Workflow | null> {
  return store.update((workflows) => {
    const index = workflows.findIndex((workflow) => workflow.id === id)
    if (index < 0) return null
    const workflow: Workflow = { ...input, id, updatedAt: new Date().toISOString() }
    workflows[index] = workflow
    return workflow
  })
}

export async function deleteWorkflow(id: string): Promise<boolean> {
  return store.update((workflows) => {
    const index = workflows.findIndex((workflow) => workflow.id === id)
    if (index < 0) return false
    workflows.splice(index, 1)
    return true
  })
}
