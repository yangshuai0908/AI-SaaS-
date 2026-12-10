import type { DocumentInput, Execution, ExecutionStep, Workflow } from '../types/domain.js'

export function createInitialSteps(workflow: Workflow): ExecutionStep[] {
  return workflow.steps.map((step) => ({
    id: step.id,
    name: step.name,
    status: 'waiting',
    startedAt: null,
    finishedAt: null,
    duration: null,
    error: null,
  }))
}

export function startStep(steps: ExecutionStep[], id: string): void {
  const step = steps.find((item) => item.id === id)
  if (!step) return
  step.status = 'running'
  step.startedAt = new Date().toISOString()
  step.error = null
}

export function finishStep(steps: ExecutionStep[], id: string, error: string | null = null): void {
  const step = steps.find((item) => item.id === id)
  if (!step) return
  step.status = error ? 'failed' : 'success'
  step.finishedAt = new Date().toISOString()
  step.error = error
  if (step.startedAt) {
    step.duration = new Date(step.finishedAt).getTime() - new Date(step.startedAt).getTime()
  }
}

export function buildExecution(
  workflow: Workflow,
  input: DocumentInput,
  steps: ExecutionStep[],
  id: string,
): Execution {
  return {
    id,
    workflowId: workflow.id,
    workflowName: workflow.name,
    input,
    output: '',
    status: 'running',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    duration: null,
    steps,
    pushResult: null,
    error: null,
  }
}

export function durationSince(startedAt: string): number {
  return Date.now() - new Date(startedAt).getTime()
}
