import { apiRequest } from './request'
import type { Workflow, WorkflowInput } from '@/types/domain'

export function listWorkflows(): Promise<Workflow[]> {
  return apiRequest<Workflow[]>({ url: '/workflows', method: 'GET' })
}

export function getWorkflow(id: string): Promise<Workflow> {
  return apiRequest<Workflow>({ url: `/workflows/${encodeURIComponent(id)}`, method: 'GET' })
}

export function createWorkflow(input: WorkflowInput): Promise<Workflow> {
  return apiRequest<Workflow>({ url: '/workflows', method: 'POST', data: input })
}

export function updateWorkflow(id: string, input: WorkflowInput): Promise<Workflow> {
  return apiRequest<Workflow>({ url: `/workflows/${encodeURIComponent(id)}`, method: 'PUT', data: input })
}

export function deleteWorkflow(id: string): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>({ url: `/workflows/${encodeURIComponent(id)}`, method: 'DELETE' })
}
