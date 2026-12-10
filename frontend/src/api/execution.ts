import { apiRequest } from './request'
import type { Execution } from '@/types/domain'

export function listExecutions(): Promise<Execution[]> {
  return apiRequest<Execution[]>({ url: '/executions', method: 'GET' })
}

export function getExecution(id: string): Promise<Execution> {
  return apiRequest<Execution>({ url: `/executions/${encodeURIComponent(id)}`, method: 'GET' })
}
