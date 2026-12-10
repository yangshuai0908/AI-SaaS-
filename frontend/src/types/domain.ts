export type StepStatus = 'waiting' | 'running' | 'success' | 'failed'
export type ExecutionStatus = 'running' | 'awaiting_confirmation' | 'success' | 'failed'

export const PRESET_WORKFLOW_ID = 'wf-official-doc-feishu'

export interface ConfigStatus {
  configured: boolean
  label: string
  detail: string
}

export interface WorkflowStep {
  id: string
  name: string
  description: string
  params: Record<string, string>
}

export interface Workflow {
  id: string
  name: string
  description: string
  enabled: boolean
  steps: WorkflowStep[]
  updatedAt: string
}

export interface WorkflowInput {
  name: string
  description: string
  enabled: boolean
  steps: WorkflowStep[]
}

export interface DocumentInput {
  docType: string
  title: string
  background: string
  keyPoints: string
  audience: string
  tone: string
  wordCount: number
}

export interface ExecutionStep {
  id: string
  name: string
  status: StepStatus
  startedAt: string | null
  finishedAt: string | null
  duration: number | null
  error: string | null
}

export interface PushResult {
  success: boolean
  message: string
  target: string
  pushedAt: string
  response: unknown
}

export interface Execution {
  id: string
  workflowId: string
  workflowName: string
  input: DocumentInput
  output: string
  status: ExecutionStatus
  startedAt: string
  finishedAt: string | null
  duration: number | null
  steps: ExecutionStep[]
  pushResult: PushResult | null
  error: string | null
}

export interface DashboardOverview {
  workflowCount: number
  enabledWorkflowCount: number
  executionCount: number
  successRate: number
  recentExecutions: Execution[]
  trend: { date: string; total: number; success: number }[]
  typeDistribution: { name: string; value: number }[]
  services: { deepseek: ConfigStatus; feishu: ConfigStatus }
  isDemoData: boolean
  generatedAt: string
}

export interface HealthData {
  status: string
  timestamp: string
  uptimeSeconds: number
}

export const stepStatusMeta: Record<StepStatus, { label: string; color: string }> = {
  waiting: { label: '等待中', color: 'default' },
  running: { label: '执行中', color: 'processing' },
  success: { label: '成功', color: 'success' },
  failed: { label: '失败', color: 'error' },
}

export const executionStatusMeta: Record<ExecutionStatus, { label: string; color: string }> = {
  running: { label: '生成中', color: 'processing' },
  awaiting_confirmation: { label: '待人工确认', color: 'warning' },
  success: { label: '已完成', color: 'success' },
  failed: { label: '失败', color: 'error' },
}

export const documentTypes = ['通知', '报告', '请示', '会议纪要', '其他'] as const
