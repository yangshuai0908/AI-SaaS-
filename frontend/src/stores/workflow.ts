import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as workflowApi from '@/api/workflow'
import { toErrorMessage } from '@/api/request'
import type { Workflow, WorkflowInput } from '@/types/domain'

export const useWorkflowStore = defineStore('workflow', () => {
  const workflows = ref<Workflow[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      workflows.value = await workflowApi.listWorkflows()
    } catch (caught) {
      error.value = toErrorMessage(caught)
    } finally {
      loading.value = false
    }
  }

  async function create(input: WorkflowInput): Promise<Workflow> {
    const workflow = await workflowApi.createWorkflow(input)
    workflows.value = [workflow, ...workflows.value]
    return workflow
  }

  async function update(id: string, input: WorkflowInput): Promise<Workflow> {
    const workflow = await workflowApi.updateWorkflow(id, input)
    const index = workflows.value.findIndex((item) => item.id === id)
    if (index >= 0) workflows.value[index] = workflow
    return workflow
  }

  async function toggle(id: string, enabled: boolean): Promise<void> {
    const target = workflows.value.find((item) => item.id === id)
    if (!target || target.enabled === enabled) return
    await update(id, { ...target, enabled })
  }

  async function remove(id: string): Promise<void> {
    await workflowApi.deleteWorkflow(id)
    workflows.value = workflows.value.filter((item) => item.id !== id)
  }

  return { workflows, loading, error, load, create, update, toggle, remove }
})
