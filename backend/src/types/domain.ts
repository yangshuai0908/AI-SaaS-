export type StepStatus = 'waiting' | 'running' | 'success' | 'failed'
export type ExecutionStatus = 'running' | 'awaiting_confirmation' | 'success' | 'failed'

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

export interface ConfigStatus {
  configured: boolean
  label: string
  detail: string
}
