<script setup lang="ts">
import { message } from 'ant-design-vue'
import { onMounted, reactive, ref } from 'vue'
import { testAiConnection, type AiTestResult } from '@/api/ai'
import { toErrorMessage } from '@/api/request'
import { testFeishu } from '@/api/feishu'
import { getSettingsStatus, saveCredentials, type SettingsStatus } from '@/api/settings'
import { useAppStore } from '@/stores/app'
import type { PushResult } from '@/types/domain'

const appStore = useAppStore()
const aiTesting = ref(false)
const feishuTesting = ref(false)
const saving = ref(false)
const aiResult = ref<AiTestResult | null>(null)
const feishuResult = ref<PushResult | null>(null)
const aiError = ref('')
const feishuError = ref('')
const configError = ref('')
const settings = ref<SettingsStatus | null>(null)

const form = reactive({
  token: '',
  deepseekApiKey: '',
  deepseekBaseUrl: '',
  deepseekModel: '',
  feishuWebhookUrl: '',
  feishuWebhookSecret: '',
  feishuBotName: '',
})

onMounted(() => {
  void loadSettings()
  void appStore.refreshStatus()
})

async function loadSettings(): Promise<void> {
  try {
    settings.value = await getSettingsStatus()
  } catch (caught) {
    configError.value = toErrorMessage(caught)
  }
}

async function refreshAll(): Promise<void> {
  await Promise.all([loadSettings(), appStore.refreshStatus()])
}

function clearForm(): void {
  form.token = ''
  form.deepseekApiKey = ''
  form.deepseekBaseUrl = ''
  form.deepseekModel = ''
  form.feishuWebhookUrl = ''
  form.feishuWebhookSecret = ''
  form.feishuBotName = ''
}

async function submitCredentials(): Promise<void> {
  configError.value = ''
  const payload = {
    token: form.token || undefined,
    deepseekApiKey: form.deepseekApiKey || undefined,
    deepseekBaseUrl: form.deepseekBaseUrl || undefined,
    deepseekModel: form.deepseekModel || undefined,
    feishuWebhookUrl: form.feishuWebhookUrl || undefined,
    feishuWebhookSecret: form.feishuWebhookSecret || undefined,
    feishuBotName: form.feishuBotName || undefined,
  }
  if (Object.values(payload).every((value) => !value)) {
    message.warning('请至少填写一项需要保存的配置')
    return
  }

  saving.value = true
  try {
    await saveCredentials(payload)
    clearForm()
    message.success('配置已保存到服务端，密钥未回显')
    await Promise.all([loadSettings(), appStore.refreshStatus()])
  } catch (caught) {
    configError.value = toErrorMessage(caught)
  } finally {
    saving.value = false
  }
}

async function runAiTest(): Promise<void> {
  aiTesting.value = true
  aiError.value = ''
  aiResult.value = null
  try {
    aiResult.value = await testAiConnection()
    message.success('DeepSeek 连通性测试成功')
  } catch (caught) {
    aiError.value = toErrorMessage(caught)
  } finally {
    aiTesting.value = false
  }
}

async function runFeishuTest(): Promise<void> {
  feishuTesting.value = true
  feishuError.value = ''
  feishuResult.value = null
  try {
    const result = await testFeishu()
    feishuResult.value = result
    if (result.success) message.success('测试消息已发送到飞书群')
    else message.error(result.message)
  } catch (caught) {
    feishuError.value = toErrorMessage(caught)
  } finally {
    feishuTesting.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <div>
      <h2 class="app-page-title">系统设置</h2>
      <p class="app-muted mt-1">可在这里配置自己的密钥；密钥只写入服务端，不回显、不存入浏览器。</p>
    </div>

    <a-alert
      v-if="settings && !settings.setup.canConfigure"
      type="warning"
      show-icon
      message="当前不允许在页面中修改密钥"
      description="公网部署时需先在后端 .env 配置 ADMIN_SETUP_TOKEN，然后才可以在此页面填写管理令牌并保存配置。"
    />
    <a-alert v-if="configError" type="error" show-icon closable :message="configError" @close="configError = ''" />

    <section class="app-card p-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold text-ink-900">配置我的密钥</h3>
          <p class="app-muted mt-1">
            留空表示不修改该项。保存后写入服务端 <code class="rounded bg-ink-50 px-1 py-0.5">.env</code>，立即生效。
          </p>
        </div>
        <a-button :loading="saving" :disabled="!settings?.setup.canConfigure" type="primary" @click="submitCredentials">
          保存配置
        </a-button>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div class="rounded-lg border border-ink-200 p-3 text-sm">
          <p class="font-medium text-ink-900">DeepSeek 当前状态</p>
          <p class="app-muted mt-1">API Key：{{ settings?.deepseek.apiKeyMasked || '未配置' }}</p>
          <p class="app-muted">接口地址：{{ settings?.deepseek.baseUrl ?? '—' }}</p>
          <p class="app-muted">模型：{{ settings?.deepseek.model ?? '—' }}</p>
        </div>
        <div class="rounded-lg border border-ink-200 p-3 text-sm">
          <p class="font-medium text-ink-900">飞书当前状态</p>
          <p class="app-muted">Webhook：{{ settings?.feishu.webhookMasked || '未配置' }}</p>
          <p class="app-muted">签名密钥：{{ settings?.feishu.secretConfigured ? '已配置' : '未配置' }}</p>
          <p class="app-muted">机器人名称：{{ settings?.feishu.botName ?? '—' }}</p>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div class="space-y-3">
          <p class="text-sm font-semibold text-ink-900">DeepSeek</p>
          <a-input-password v-model:value="form.deepseekApiKey" password placeholder="新的 DEEPSEEK_API_KEY（留空不修改）" />
          <a-input v-model:value="form.deepseekBaseUrl" placeholder="DEEPSEEK_BASE_URL（留空不修改）" />
          <a-input v-model:value="form.deepseekModel" placeholder="DEEPSEEK_MODEL（留空不修改）" />
        </div>
        <div class="space-y-3">
          <p class="text-sm font-semibold text-ink-900">飞书群机器人</p>
          <a-input-password v-model:value="form.feishuWebhookUrl" password placeholder="新的 FEISHU_WEBHOOK_URL（留空不修改）" />
          <a-input-password v-model:value="form.feishuWebhookSecret" password placeholder="FEISHU_WEBHOOK_SECRET（留空不修改）" />
          <a-input v-model:value="form.feishuBotName" placeholder="FEISHU_BOT_NAME（留空不修改）" />
        </div>
      </div>

      <div v-if="settings?.setup.requiresToken && settings.setup.canConfigure" class="mt-4 max-w-md">
        <a-input-password v-model:value="form.token" password placeholder="管理令牌 ADMIN_SETUP_TOKEN（公网部署时需要）" />
      </div>

      <div class="mt-4 flex flex-wrap gap-3">
        <a-button type="primary" :loading="saving" :disabled="!settings?.setup.canConfigure" @click="submitCredentials">
          保存我的配置
        </a-button>
        <a-button :disabled="saving" @click="clearForm">清空表单</a-button>
        <span class="app-muted self-center">密钥只写入你自己的服务端 .env，不回显、不存浏览器。</span>
      </div>
    </section>

    <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <section class="app-card p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-base font-semibold text-ink-900">DeepSeek</h3>
            <p class="app-muted mt-1">用于公文正文流式生成。</p>
          </div>
          <a-tag :color="appStore.services.deepseek.configured ? 'success' : 'warning'">
            {{ appStore.services.deepseek.configured ? '已配置' : '未配置' }}
          </a-tag>
        </div>

        <div class="mt-4 rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm">
          <p>{{ appStore.services.deepseek.detail }}</p>
          <p class="app-muted mt-1">当前密钥：{{ settings?.deepseek.apiKeyMasked || '未配置' }}</p>
          <p class="app-muted mt-1">环境变量：DEEPSEEK_API_KEY、DEEPSEEK_BASE_URL、DEEPSEEK_MODEL</p>
        </div>

        <a-alert v-if="aiError" type="error" show-icon class="mt-4" :message="aiError" />
        <a-alert v-if="aiResult" type="success" show-icon class="mt-4" :message="`连接正常 · 模型 ${aiResult.model}`">
          <template #description>返回预览：{{ aiResult.preview }}</template>
        </a-alert>

        <div class="mt-4 flex flex-wrap gap-3">
          <a-button type="primary" :loading="aiTesting" @click="runAiTest">测试连通性</a-button>
          <a-button @click="refreshAll">刷新状态</a-button>
        </div>
      </section>

      <section class="app-card p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-base font-semibold text-ink-900">飞书群机器人</h3>
            <p class="app-muted mt-1">人工确认后向 Webhook 绑定的群发送真实消息。</p>
          </div>
          <a-tag :color="appStore.services.feishu.configured ? 'success' : 'warning'">
            {{ appStore.services.feishu.configured ? '已配置' : '未配置' }}
          </a-tag>
        </div>

        <div class="mt-4 rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm">
          <p>{{ appStore.services.feishu.detail }}</p>
          <p class="app-muted mt-1">当前 Webhook：{{ settings?.feishu.webhookMasked || '未配置' }}</p>
          <p class="app-muted mt-1">环境变量：FEISHU_WEBHOOK_URL、FEISHU_WEBHOOK_SECRET（可选）、FEISHU_BOT_NAME</p>
          <p class="app-muted mt-1">Webhook 只绑定其所属群，不支持在前端任意选择群。</p>
        </div>

        <a-alert v-if="feishuError" type="error" show-icon class="mt-4" :message="feishuError" />
        <a-alert
          v-if="feishuResult"
          :type="feishuResult.success ? 'success' : 'error'"
          show-icon
          class="mt-4"
          :message="feishuResult.message"
        />

        <div class="mt-4 flex flex-wrap gap-3">
          <a-button type="primary" :loading="feishuTesting" @click="runFeishuTest">发送测试消息</a-button>
          <a-button @click="refreshAll">刷新状态</a-button>
        </div>
      </section>
    </div>

    <section class="app-card p-5">
      <h3 class="mb-3 text-sm font-semibold text-ink-900">分发说明</h3>
      <ol class="list-decimal space-y-2 pl-5 text-sm leading-6 text-ink-700">
        <li>把项目发给别人时，<strong>不要包含</strong> <code class="rounded bg-ink-50 px-1 py-0.5">backend/.env</code>；对方启动后在本页填写自己的密钥即可。</li>
        <li>本机访问时可直接在上方配置；如果部署到公网，请先在服务端 <code class="rounded bg-ink-50 px-1 py-0.5">.env</code> 设置 <code class="rounded bg-ink-50 px-1 py-0.5">ADMIN_SETUP_TOKEN</code>，再到本页输入该令牌。</li>
        <li>DeepSeek 使用兼容 OpenAI Chat Completions 的地址和模型名；飞书填写目标群自定义机器人 Webhook。</li>
        <li>保存后配置立即生效；如需完全重置，可编辑 <code class="rounded bg-ink-50 px-1 py-0.5">backend/.env</code> 后重启后端。</li>
        <li>不要把密钥发在聊天、截图或公开仓库里；如已泄露请及时轮换。</li>
      </ol>
    </section>
  </div>
</template>
