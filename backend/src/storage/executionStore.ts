import { JsonStore } from './jsonStore.js'
import type { Execution } from '../types/domain.js'

const store = new JsonStore<Execution[]>('executions.json', () => [])

export async function listExecutions(): Promise<Execution[]> {
  const executions = await store.read()
  return executions.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export async function getExecution(id: string): Promise<Execution | null> {
  const executions = await store.read()
  return executions.find((execution) => execution.id === id) ?? null
}

export async function createExecution(execution: Execution): Promise<Execution> {
  return store.update((executions) => {
    executions.push(execution)
    return execution
  })
}

export async function updateExecution(id: string, patch: Partial<Execution>): Promise<Execution | null> {
  return store.update((executions) => {
    const index = executions.findIndex((execution) => execution.id === id)
    if (index < 0) return null
    const updated: Execution = { ...executions[index], ...patch, id }
    executions[index] = updated
    return updated
  })
}
