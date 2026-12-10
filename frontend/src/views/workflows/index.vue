<script setup lang="ts">
import { message, Modal } from 'ant-design-vue'
import { onMounted, reactive, ref } from 'vue'
import { getWorkflow } from '@/api/workflow'
import { toErrorMessage } from '@/api/request'
import WorkflowNode from '@/components/WorkflowNode.vue'
import { useWorkflowStore } from '@/stores/workflow'
import type { Workflow, WorkflowInput, WorkflowStep } from '@/types/domain'

const store = useWorkflowStore()
const detail = ref<Workflow | null>(null)
const detailVisible = ref(false)
const detailLoading = ref(false)
const modalVisible = ref(false)
const editingId = ref<string | null>(null)
const saving = ref(false)
const actionError = ref('')

const formState = reactive<WorkflowInput>({
  name: '',
  description: '',
  enabled: true,
  steps: [],
})

const columns = [
  { title: '工作流名称', dataIndex: 'name', key: 'name' },
  { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
  { title: '步骤数', key: 'stepCount', width: 90 },
  { title: '状态', key: 'enabled', width: 100 },
  { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 170 },
  { title: '操作', key: 'actions', width: 260 },
]

onMounted(() => {
  void store.load()
})

function newStep(): WorkflowStep {
  return {
    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    description: '',
    params: {},
  }
}

function openCreate(): void {
  editingId.value = null
  actionError.value = ''
  formState.name = ''
  formState.description = ''
  formState.enabled = true
  formState.steps = [
    { id: 'step-intake', name: '接收任务', description: '收集公文需求', params: {} },
    { id: 'step-generate', name: '生成公文', description: '调用 DeepSeek 生成正文', params: {} },
    { id: 'step-confirm', name: '人工确认', description: '确认后推送飞书', params: {} },
  ]
  modalVisible.value = true
}

function openEdit(workflow: Workflow): void {
  editingId.value = workflow.id
  actionError.value = ''
  formState.name = workflow.name
  formState.description = workflow.description
  formState.enabled = workflow.enabled
  formState.steps = workflow.steps.map((step) => ({ ...step, params: { ...step.params } }))
  modalVisible.value = true
}

function removeStep(index: number): void {
  formState.steps.splice(index, 1)
}

async function submit(): Promise<void> {
  actionError.value = ''
  if (!formState.name.trim()) {
    actionError.value = '请填写工作流名称'
    return
  }
  if (formState.steps.length === 0 || formState.steps.some((step) => !step.name.trim())) {
    actionError.value = '请至少配置一个步骤，且步骤名称不能为空'
    return
  }
  saving.value = true
  try {
    const payload: WorkflowInput = {
      name: formState.name.trim(),
      description: formState.description.trim(),
      enabled: formState.enabled,
      steps: formState.steps.map((step) => ({
        ...step,
        id: step.id.trim() || newStep().id,
        name: step.name.trim(),
        description: step.description.trim(),
      })),
    }
    if (editingId.value) {
      await store.update(editingId.value, payload)
      message.success('工作流已保存')
    } else {
      await store.create(payload)
      message.success('工作流已创建')
    }
    modalVisible.value = false
  } catch (caught) {
    actionError.value = toErrorMessage(caught)
  } finally {
    saving.value = false
  }
}

async function toggle(workflow: Workflow, enabled: boolean): Promise<void> {
  try {
    await store.toggle(workflow.id, enabled)
    message.success(enabled ? '工作流已启用' : '工作流已停用')
  } catch (caught) {
    message.error(toErrorMessage(caught))
  }
}

function confirmDelete(workflow: Workflow): void {
  Modal.confirm({
    title: '删除工作流',
    content: `确定删除「${workflow.name}」？此操作不可撤销。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      try {
        await store.remove(workflow.id)
        message.success('工作流已删除')
      } catch (caught) {
        message.error(toErrorMessage(caught))
      }
    },
  })
}

async function openDetail(id: string): Promise<void> {
  detailLoading.value = true
  detailVisible.value = true
  detail.value = null
  try {
    detail.value = await getWorkflow(id)
  } catch (caught) {
    message.error(toErrorMessage(caught))
  } finally {
    detailLoading.value = false
  }
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="app-page-title">工作流管理</h2>
        <p class="app-muted mt-1">配置工作流步骤与参数；预置工作流可直接用于公文生成与飞书推送。</p>
      </div>
      <a-button type="primary" @click="openCreate">新建工作流</a-button>
    </div>

    <a-alert v-if="store.error" type="error" show-icon :message="store.error">
      <template #action>
        <a-button size="small" @click="store.load()">重试</a-button>
      </template>
    </a-alert>

    <section class="app-card p-5">
      <a-table
        :columns="columns"
        :data-source="store.workflows"
        :loading="store.loading"
        row-key="id"
        :pagination="false"
        :scroll="{ x: 900 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <button class="text-left font-medium text-brand-600 hover:underline" @click="openDetail((record as Workflow).id)">
              {{ (record as Workflow).name }}
            </button>
          </template>
          <template v-else-if="column.key === 'description'">
            <span class="text-ink-500">{{ (record as Workflow).description || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'stepCount'">
            {{ (record as Workflow).steps.length }}
          </template>
          <template v-else-if="column.key === 'enabled'">
            <a-switch
              :checked="(record as Workflow).enabled"
              checked-children="启用"
              un-checked-children="停用"
              @change="toggle((record as Workflow), $event as boolean)"
            />
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            <span class="text-xs text-ink-500">{{ formatTime((record as Workflow).updatedAt) }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="flex flex-wrap gap-2">
              <a-button size="small" @click="openDetail((record as Workflow).id)">详情</a-button>
              <a-button size="small" @click="openEdit(record as Workflow)">编辑</a-button>
              <a-button size="small" danger @click="confirmDelete(record as Workflow)">删除</a-button>
            </div>
          </template>
        </template>
      </a-table>
      <a-empty v-if="!store.loading && store.workflows.length === 0" description="暂无工作流" class="py-8" />
    </section>

    <a-modal
      v-model:open="modalVisible"
      :title="editingId ? '编辑工作流' : '新建工作流'"
      :confirm-loading="saving"
      ok-text="保存"
      cancel-text="取消"
      width="720px"
      @ok="submit"
    >
      <a-alert v-if="actionError" type="error" show-icon class="mb-4" :message="actionError" />
      <a-form layout="vertical">
        <a-form-item label="工作流名称" required>
          <a-input v-model:value="formState.name" placeholder="例如：AI 公文生成与飞书推送" />
        </a-form-item>
        <a-form-item label="描述">
          <a-textarea v-model:value="formState.description" :rows="2" placeholder="简要说明工作流用途" />
        </a-form-item>
        <a-form-item label="启用状态">
          <a-switch v-model:checked="formState.enabled" checked-children="启用" un-checked-children="停用" />
        </a-form-item>
        <a-form-item label="执行步骤">
          <div
            v-for="(step, index) in formState.steps"
            :key="step.id"
            class="mb-3 rounded-lg border border-ink-200 bg-ink-50 p-3"
          >
            <div class="mb-2 flex items-center justify-between">
              <span class="text-sm font-medium text-ink-900">步骤 {{ index + 1 }}</span>
              <a-button type="link" danger size="small" @click="removeStep(index)">移除</a-button>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a-input v-model:value="step.name" placeholder="步骤名称" />
              <a-input v-model:value="step.description" placeholder="步骤说明" />
            </div>
            <p v-if="Object.keys(step.params).length > 0" class="app-muted mt-2 text-xs">
              参数：{{ Object.entries(step.params).map(([key, value]) => `${key}=${value}`).join('，') }}
            </p>
          </div>
          <a-button type="dashed" block @click="formState.steps.push(newStep())">添加步骤</a-button>
        </a-form-item>
      </a-form>
    </a-modal>

    <a-drawer
      v-model:open="detailVisible"
      title="工作流详情"
      :width="520"
      :body-style="{ padding: '20px 24px' }"
    >
      <a-spin :spinning="detailLoading" class="block">
        <template v-if="detail">
          <h3 class="text-lg font-semibold text-ink-900">{{ detail.name }}</h3>
          <p class="app-muted mt-2">{{ detail.description || '暂无描述' }}</p>
          <div class="mt-4 flex items-center gap-3 text-sm">
            <a-tag :color="detail.enabled ? 'success' : 'default'">
              {{ detail.enabled ? '已启用' : '已停用' }}
            </a-tag>
            <span class="text-ink-500">更新于 {{ formatTime(detail.updatedAt) }}</span>
          </div>
          <div class="mt-6">
            <h4 class="mb-4 text-sm font-semibold text-ink-900">步骤配置（{{ detail.steps.length }}）</h4>
            <WorkflowNode
              v-for="(step, index) in detail.steps"
              :key="step.id"
              :name="step.name"
              :description="step.description"
              :index="index"
            />
          </div>
        </template>
      </a-spin>
    </a-drawer>
  </div>
</template>
