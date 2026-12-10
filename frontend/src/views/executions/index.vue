<script setup lang="ts">
import { message } from 'ant-design-vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { getExecution, listExecutions } from '@/api/execution'
import { pushFeishu } from '@/api/feishu'
import { toErrorMessage } from '@/api/request'
import ExecutionLog from '@/components/ExecutionLog.vue'
import {
  executionStatusMeta,
  type Execution,
  type ExecutionStatus,
} from '@/types/domain'

const route = useRoute()
const executions = ref<Execution[]>([])
const loading = ref(false)
const error = ref('')
const keyword = ref('')
const statusFilter = ref<ExecutionStatus | undefined>(undefined)
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<Execution | null>(null)
const retrying = ref(false)

const statusOptions = [
  { label: '全部状态', value: undefined },
  { label: '生成中', value: 'running' },
  { label: '待人工确认', value: 'awaiting_confirmation' },
  { label: '已完成', value: 'success' },
  { label: '失败', value: 'failed' },
]

const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return executions.value.filter((execution) => {
    const matchesStatus = !statusFilter.value || execution.status === statusFilter.value
    const matchesSearch =
      !search ||
      [execution.id, execution.workflowName, execution.input.title].some((value) =>
        value.toLowerCase().includes(search),
      )
    return matchesStatus && matchesSearch
  })
})

const columns = [
  { title: '执行编号', dataIndex: 'id', key: 'id', width: 150 },
  { title: '工作流', dataIndex: 'workflowName', key: 'workflowName' },
  { title: '公文主题', key: 'title' },
  { title: '开始时间', dataIndex: 'startedAt', key: 'startedAt', width: 160 },
  { title: '耗时', dataIndex: 'duration', key: 'duration', width: 100 },
  { title: '执行状态', dataIndex: 'status', key: 'status', width: 120 },
  { title: '推送状态', key: 'push', width: 120 },
  { title: '操作', key: 'actions', width: 90 },
]

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    executions.value = await listExecutions()
  } catch (caught) {
    error.value = toErrorMessage(caught)
  } finally {
    loading.value = false
  }
}

async function openDetail(id: string): Promise<void> {
  detailLoading.value = true
  detailVisible.value = true
  detail.value = null
  try {
    detail.value = await getExecution(id)
  } catch (caught) {
    error.value = toErrorMessage(caught)
  } finally {
    detailLoading.value = false
  }
}

async function retryPush(): Promise<void> {
  if (!detail.value) return
  retrying.value = true
  try {
    const result = await pushFeishu({ executionId: detail.value.id, content: detail.value.output })
    if (result.success) {
      message.success('推送成功')
      detail.value = await getExecution(detail.value.id)
      await load()
    } else {
      message.error(result.message)
    }
  } catch (caught) {
    message.error(toErrorMessage(caught))
  } finally {
    retrying.value = false
  }
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}

function formatDuration(duration: number | null): string {
  if (duration === null) return '—'
  return duration >= 1000 ? `${(duration / 1000).toFixed(1)} s` : `${duration} ms`
}

function statusMetaOf(status: ExecutionStatus) {
  return executionStatusMeta[status] ?? { label: status, color: 'default' }
}

function pushLabel(execution: Execution): { label: string; color: string } {
  if (!execution.pushResult) return { label: '未推送', color: 'default' }
  return execution.pushResult.success
    ? { label: '推送成功', color: 'success' }
    : { label: '推送失败', color: 'error' }
}

function prettyJson(value: unknown): string {
  if (value === null || value === undefined) return '—'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

onMounted(async () => {
  await load()
  const id = route.query.id
  if (typeof id === 'string' && id) await openDetail(id)
})
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="app-page-title">执行记录</h2>
        <p class="app-muted mt-1">记录来自本地 JSON 存储，包含节点状态、耗时、错误与飞书响应。</p>
      </div>
      <a-button :loading="loading" @click="load">刷新</a-button>
    </div>

    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="load">重试</a-button></template>
    </a-alert>

    <section class="app-card p-5">
      <div class="mb-4 flex flex-wrap gap-3">
        <a-input-search
          v-model:value="keyword"
          placeholder="搜索执行编号、工作流或主题"
          allow-clear
          class="max-w-xs"
        />
        <a-select v-model:value="statusFilter" placeholder="状态筛选" class="w-40">
          <a-select-option v-for="option in statusOptions" :key="option.value ?? 'all'" :value="option.value">
            {{ option.label }}
          </a-select-option>
        </a-select>
        <span class="app-muted self-center">共 {{ filtered.length }} 条记录</span>
      </div>

      <a-table
        :columns="columns"
        :data-source="filtered"
        :loading="loading"
        row-key="id"
        :pagination="{ pageSize: 8, showSizeChanger: false }"
        :scroll="{ x: 1000 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'id'">
            <span class="font-mono text-xs text-ink-500">{{ (record as Execution).id.slice(0, 8) }}</span>
          </template>
          <template v-else-if="column.key === 'title'">
            <span class="line-clamp-1">{{ (record as Execution).input.title }}</span>
          </template>
          <template v-else-if="column.key === 'startedAt'">
            {{ formatTime((record as Execution).startedAt) }}
          </template>
          <template v-else-if="column.key === 'duration'">
            {{ formatDuration((record as Execution).duration) }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusMetaOf((record as Execution).status).color">
              {{ statusMetaOf((record as Execution).status).label }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'push'">
            <a-tag :color="pushLabel(record as Execution).color">{{ pushLabel(record as Execution).label }}</a-tag>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail((record as Execution).id)">详情</a-button>
          </template>
        </template>
      </a-table>
      <a-empty v-if="!loading && executions.length === 0" description="暂无执行记录" class="py-8" />
    </section>

    <a-drawer
      v-model:open="detailVisible"
      title="执行详情"
      :width="640"
      :body-style="{ padding: '20px 24px' }"
    >
      <a-spin :spinning="detailLoading" class="block">
        <template v-if="detail">
          <div class="flex flex-wrap items-center gap-2">
            <a-tag :color="statusMetaOf(detail.status).color">{{ statusMetaOf(detail.status).label }}</a-tag>
            <a-tag :color="pushLabel(detail).color">{{ pushLabel(detail).label }}</a-tag>
            <span class="font-mono text-xs text-ink-500">{{ detail.id }}</span>
          </div>

          <div v-if="detail.status === 'failed' && detail.pushResult?.success !== true && detail.output" class="mt-4">
            <a-alert
              type="warning"
              show-icon
              message="推送失败"
              description="请先到飞书群确认是否收到消息；确认未收到后再重试，避免重复发送。"
            />
            <a-button type="primary" size="small" class="mt-3" :loading="retrying" @click="retryPush">
              重试推送
            </a-button>
          </div>

          <h3 class="mt-4 text-base font-semibold text-ink-900">{{ detail.input.title }}</h3>
          <p class="app-muted mt-1">
            {{ detail.workflowName }} · {{ formatTime(detail.startedAt) }} · 耗时 {{ formatDuration(detail.duration) }}
          </p>

          <div class="mt-5 rounded-lg border border-ink-200 p-4">
            <h4 class="mb-2 text-sm font-semibold text-ink-900">输入摘要</h4>
            <div class="space-y-1 text-sm">
              <p><span class="text-ink-500">公文类型：</span>{{ detail.input.docType }}</p>
              <p><span class="text-ink-500">目标读者：</span>{{ detail.input.audience || '未提供' }}</p>
              <p><span class="text-ink-500">背景资料：</span>{{ detail.input.background || '未提供' }}</p>
              <p><span class="text-ink-500">核心要点：</span>{{ detail.input.keyPoints || '未提供' }}</p>
              <p><span class="text-ink-500">字数要求：</span>{{ detail.input.wordCount }}</p>
            </div>
          </div>

          <div class="mt-5">
            <h4 class="mb-3 text-sm font-semibold text-ink-900">节点耗时</h4>
            <ExecutionLog :steps="detail.steps" />
          </div>

          <div v-if="detail.error" class="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p class="font-semibold">错误信息</p>
            <p class="mt-1">{{ detail.error }}</p>
          </div>

          <div class="mt-5">
            <h4 class="mb-2 text-sm font-semibold text-ink-900">AI 输出</h4>
            <pre class="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-ink-200 bg-ink-50 p-3 text-xs leading-6">{{ detail.output || '暂无输出' }}</pre>
          </div>

          <div class="mt-5">
            <h4 class="mb-2 text-sm font-semibold text-ink-900">飞书响应</h4>
            <pre class="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-ink-200 bg-ink-50 p-3 text-xs">{{ prettyJson(detail.pushResult?.response) }}</pre>
          </div>
        </template>
      </a-spin>
    </a-drawer>
  </div>
</template>
