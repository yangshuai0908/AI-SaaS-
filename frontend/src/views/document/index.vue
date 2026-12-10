<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { generateDocument, getAiStatus } from '@/api/ai'
import { pushFeishu } from '@/api/feishu'
import { apiRequest, toErrorMessage } from '@/api/request'
import WorkflowNode from '@/components/WorkflowNode.vue'
import { useAppStore } from '@/stores/app'
import {
  PRESET_WORKFLOW_ID,
  type ConfigStatus,
  type DocumentInput,
  type ExecutionStep,
  type StepStatus,
  type Workflow,
} from '@/types/domain'

const appStore = useAppStore()
const aiStatus = ref<ConfigStatus | null>(null)
const workflowId = ref<string | undefined>(undefined)
const form = reactive<DocumentInput>({
  docType: '通知',
  title: '',
  background: '',
  keyPoints: '',
  audience: '',
  tone: '正式、简洁',
  wordCount: 1200,
})
const steps = ref<ExecutionStep[]>([])
const content = ref('')
const executionId = ref<string | null>(null)
const generating = ref(false)
const error = ref('')
const confirmVisible = ref(false)
const pushing = ref(false)
let controller: AbortController | null = null

const wordCount = computed(() => content.value.replace(/\s/g, '').length)
const canGenerate = computed(() => aiStatus.value?.configured === true)
const canPush = computed(() => Boolean(executionId.value && content.value.trim() && !generating.value))

const docTypes = ['通知', '报告', '请示', '会议纪要', '其他']

onMounted(async () => {
  const [statusResult, workflowResult] = await Promise.allSettled([
    getAiStatus(),
    apiRequest<Workflow[]>({ url: '/workflows', method: 'GET' }),
  ])
  if (statusResult.status === 'fulfilled') aiStatus.value = statusResult.value
  if (workflowResult.status === 'fulfilled') {
    const workflows = workflowResult.value
    const workflow =
      workflows.find((item) => item.id === PRESET_WORKFLOW_ID && item.enabled) ??
      workflows.find((item) => item.enabled)
    if (workflow) {
      workflowId.value = workflow.id
      steps.value = workflow.steps.map((step) => ({
        id: step.id,
        name: step.name,
        status: 'waiting',
        startedAt: null,
        finishedAt: null,
        duration: null,
        error: null,
      }))
    }
  }
})

function resetSteps(): void {
  steps.value = steps.value.map((step) => ({
    ...step,
    status: 'waiting',
    startedAt: null,
    finishedAt: null,
    duration: null,
    error: null,
  }))
}

function updateStep(id: string, status: StepStatus, stepError: string | null = null): void {
  const step = steps.value.find((item) => item.id === id)
  if (!step) return
  step.status = status
  step.error = stepError
  if (status === 'running' && !step.startedAt) step.startedAt = new Date().toISOString()
  if (status === 'success' || status === 'failed') {
    step.finishedAt = new Date().toISOString()
    if (step.startedAt) {
      step.duration = new Date(step.finishedAt).getTime() - new Date(step.startedAt).getTime()
    }
  }
}

async function startGeneration(): Promise<void> {
  if (!form.title.trim()) {
    message.error('请填写公文标题/主题')
    return
  }
  if (!canGenerate.value) {
    message.warning('DeepSeek 未配置 API Key，无法生成')
    return
  }

  generating.value = true
  error.value = ''
  content.value = ''
  executionId.value = null
  resetSteps()
  controller = new AbortController()

  try {
    await generateDocument(
      { ...form },
      {
        onStart: (payload) => {
          executionId.value = payload.executionId
          steps.value = payload.steps
        },
        onDelta: (text) => {
          content.value += text
          updateStep('step-ai', 'running')
        },
        onStep: (stepId, status) => updateStep(stepId, status),
        onDone: () => {
          updateStep('step-confirm', 'running')
        },
      },
      { workflowId: workflowId.value, signal: controller.signal },
    )
    message.success('公文生成完成，请核对后人工确认推送')
  } catch (caught) {
    const reason = toErrorMessage(caught)
    error.value = reason
    const running = steps.value.find((step) => step.status === 'running')
    if (running) updateStep(running.id, 'failed', reason)
  } finally {
    generating.value = false
    controller = null
  }
}

function cancelGeneration(): void {
  controller?.abort()
  error.value = '正在取消生成……'
}

async function copyContent(): Promise<void> {
  if (!content.value.trim()) return
  try {
    await navigator.clipboard.writeText(content.value)
    message.success('正文已复制')
  } catch {
    message.error('复制失败，请手动选择文本')
  }
}

async function confirmPush(): Promise<void> {
  if (!executionId.value || !content.value.trim()) {
    message.error('没有可推送的正文')
    return
  }
  pushing.value = true
  error.value = ''
  try {
    const result = await pushFeishu({ executionId: executionId.value, content: content.value })
    if (result.success) {
      updateStep('step-confirm', 'success')
      updateStep('step-push', 'success')
      confirmVisible.value = false
      message.success(result.message)
      void appStore.refreshStatus()
    } else {
      updateStep('step-push', 'failed', result.message)
      error.value = result.message
      confirmVisible.value = false
      message.error(result.message)
    }
  } catch (caught) {
    const reason = toErrorMessage(caught)
    updateStep('step-push', 'failed', reason)
    error.value = reason
    message.error(reason)
  } finally {
    pushing.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="app-page-title">AI 文档生成</h2>
        <p class="app-muted mt-1">填写公文需求 → DeepSeek 流式生成 → 人工确认 → 飞书推送</p>
      </div>
      <a-tag :color="canGenerate ? 'success' : 'warning'">
        {{ canGenerate ? 'DeepSeek 已配置' : 'DeepSeek 未配置' }}
      </a-tag>
    </div>

    <a-alert
      v-if="!canGenerate"
      type="warning"
      show-icon
      message="尚未配置 DeepSeek"
      description="请在后端 .env 中配置 DEEPSEEK_API_KEY 后刷新页面，方可进行真实流式生成。"
    />
    <a-alert
      v-if="error"
      type="error"
      show-icon
      :message="error"
      class="mb-1"
      closable
      @close="error = ''"
    />

    <div class="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <section class="app-card p-5 xl:col-span-5">
        <h3 class="mb-4 text-sm font-semibold text-ink-900">公文需求</h3>
        <a-form layout="vertical">
          <a-form-item label="公文类型" required>
            <a-select v-model:value="form.docType">
              <a-select-option v-for="type in docTypes" :key="type" :value="type">{{ type }}</a-select-option>
            </a-select>
          </a-form-item>
          <a-form-item label="标题/主题" required>
            <a-input v-model:value="form.title" placeholder="例如：关于开展年度安全检查的通知" />
          </a-form-item>
          <a-form-item label="背景资料">
            <a-textarea v-model:value="form.background" :rows="3" placeholder="请填写真实背景资料，缺失信息将由模型标记待补充" />
          </a-form-item>
          <a-form-item label="核心要点">
            <a-textarea v-model:value="form.keyPoints" :rows="4" placeholder="逐条列出需要写入公文的要点" />
          </a-form-item>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a-form-item label="目标读者">
              <a-input v-model:value="form.audience" placeholder="例如：各部门负责人" />
            </a-form-item>
            <a-form-item label="语气风格">
              <a-input v-model:value="form.tone" placeholder="例如：正式、简洁" />
            </a-form-item>
          </div>
          <a-form-item label="字数要求">
            <a-input-number v-model:value="form.wordCount" :min="100" :max="10000" :step="100" class="w-full" />
          </a-form-item>
          <div class="flex flex-wrap gap-3">
            <a-button type="primary" :loading="generating" :disabled="!canGenerate" @click="startGeneration">
              {{ generating ? '生成中……' : '开始生成' }}
            </a-button>
            <a-button v-if="generating" danger @click="cancelGeneration">取消生成</a-button>
            <a-button v-else :disabled="!content.trim() || generating" @click="startGeneration">重新生成</a-button>
          </div>
        </a-form>
      </section>

      <section class="app-card flex flex-col p-5 xl:col-span-7">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-semibold text-ink-900">生成结果</h3>
            <p class="app-muted mt-1">
              执行编号：{{ executionId ?? '—' }} · 字数：{{ wordCount }} / {{ form.wordCount }}
            </p>
          </div>
          <div class="flex gap-2">
            <a-button size="small" :disabled="!content.trim()" @click="copyContent">复制</a-button>
            <a-button size="small" type="primary" :disabled="!canPush" @click="confirmVisible = true">
              确认并推送
            </a-button>
          </div>
        </div>

        <div class="mb-5 rounded-lg border border-ink-200 bg-ink-50 p-4">
          <p class="mb-3 text-xs font-medium uppercase tracking-wider text-ink-500">工作流节点</p>
          <div v-if="steps.length === 0" class="app-muted">尚未开始执行</div>
          <template v-else>
            <WorkflowNode
              v-for="(step, index) in steps"
              :key="step.id"
              :name="step.name"
              :status="step.status"
              :error="step.error ?? undefined"
              :index="index"
              :meta="step.duration !== null ? `耗时 ${step.duration} ms` : ''"
            />
          </template>
        </div>

        <a-textarea
          v-model:value="content"
          :rows="18"
          placeholder="生成后的公文正文将显示在此处，可直接编辑修改。"
          class="flex-1"
        />
        <p class="app-muted mt-2">生成内容为初稿，请人工核对事实、数字与格式后再推送。</p>
      </section>
    </div>

    <a-modal
      v-model:open="confirmVisible"
      title="人工确认推送"
      ok-text="确认并推送"
      cancel-text="返回修改"
      :confirm-loading="pushing"
      @ok="confirmPush"
    >
      <div class="space-y-3">
        <a-alert
          type="info"
          show-icon
          message="推送不可撤回"
          description="请确认正文内容已核对；点击确认后将真实发送到配置中的飞书群。"
        />
        <div class="rounded-lg border border-ink-200 p-3 text-sm">
          <p><span class="text-ink-500">目标群：</span>{{ appStore.services.feishu.label }}</p>
          <p><span class="text-ink-500">公文类型：</span>{{ form.docType }}</p>
          <p><span class="text-ink-500">主题：</span>{{ form.title }}</p>
          <p class="mt-2 text-ink-500">内容摘要：</p>
          <p class="line-clamp-3">{{ content.slice(0, 180) }}{{ content.length > 180 ? '……' : '' }}</p>
        </div>
      </div>
    </a-modal>
  </div>
</template>
