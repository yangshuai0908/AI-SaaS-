<script setup lang="ts">
import { message } from 'ant-design-vue'
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { testAiConnection, type AiTestResult } from '@/api/ai'
import { toErrorMessage } from '@/api/request'
import { testFeishu } from '@/api/feishu'
import { getSettingsStatus, saveCredentials, type SettingsStatus } from '@/api/settings'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import type { PushResult } from '@/types/domain'

const router = useRouter()
const appStore = useAppStore()
const auth = useAuthStore()
const aiTesting = ref(false)
const feishuTesting = ref(false)
const saving = ref(false)
const changingPassword = ref(false)
const aiResult = ref<AiTestResult | null>(null)
const feishuResult = ref<PushResult | null>(null)
const aiError = ref('')
const feishuError = ref('')
const configError = ref('')
const passwordError = ref('')
const settings = ref<SettingsStatus | null>(null)

const form = reactive({
  deepseekApiKey: '',
  deepseekBaseUrl: '',
  deepseekModel: '',
  feishuWebhookUrl: '',
  feishuWebhookSecret: '',
  feishuBotName: '',
})

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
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
    message.success('配置已加密保存，仅对当前账号生效')
    await Promise.all([loadSettings(), appStore.refreshStatus()])
  } catch (caught) {
    configError.value = toErrorMessage(caught)
  } finally {
    saving.value = false
  }
}

async function submitPassword(): Promise<void> {
  passwordError.value = ''
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordError.value = '两次输入的新密码不一致'
    return
  }
  changingPassword.value = true
  try {
    await auth.changePassword(passwordForm.currentPassword, passwordForm.newPassword)
    message.success('密码已修改，请重新登录')
    await router.replace({ name: 'login' })
  } catch (caught) {
    passwordError.value = toErrorMessage(caught)
  } finally {
    changingPassword.value = false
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
      <h2 class="app-page-title">账号与设置</h2>
      <p class="app-muted mt-1">当前登录：{{ auth.user?.email }}。密钥、工作流和执行记录均按账号隔离。</p>
    </div>

    <a-alert v-if="configError" type="error" show-icon closable :message="configError" @close="configError = ''" />

    <section class="app-card p-5">
      <h3 class="text-sm font-semibold text-ink-900">账号安全</h3>
      <p class="app-muted mt-1 text-sm">修改密码后该账号所有会话都会失效，需要用新密码重新登录。</p>
      <a-alert v-if="passwordError" type="error" show-icon closable class="mt-3" :message="passwordError" @close="passwordError = ''" />
      <div class="mt-4 grid gap-4 md:grid-cols-3">
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700" for="current-password">当前密码</label>
          <a-input-password id="current-password" v-model:value="passwordForm.currentPassword" autocomplete="current-password" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700" for="new-password">新密码</label>
          <a-input-password id="new-password" v-model:value="passwordForm.newPassword" autocomplete="new-password" placeholder="至少 8 个字符" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700" for="confirm-password">确认新密码</label>
          <a-input-password id="confirm-password" v-model:value="passwordForm.confirmPassword" autocomplete="new-password" />
        </div>
      </div>
      <div class="mt-4">
        <a-button type="primary" :loading="changingPassword" @click="submitPassword">修改密码</a-button>
      </div>
    </section>

    <section class="app-card p-5">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-semibold text-ink-900">我的密钥</h3>
          <p class="app-muted mt-1 text-sm">只写入当前账号的数据库记录，经过 AES-256-GCM 加密；其他账号无法读取或使用。</p>
        </div>
        <a-tag color="blue">账号隔离</a-tag>
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700">DeepSeek API Key</label>
          <a-input-password v-model:value="form.deepseekApiKey" placeholder="留空表示不修改" autocomplete="off" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700">DeepSeek Base URL</label>
          <a-input v-model:value="form.deepseekBaseUrl" placeholder="https://api.deepseek.com/v1" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700">DeepSeek 模型</label>
          <a-input v-model:value="form.deepseekModel" placeholder="deepseek-chat" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-ink-700">飞书机器人名称</label>
          <a-input v-model:value="form.feishuBotName" placeholder="AI 公文助手" />
        </div>
        <div class="lg:col-span-2">
          <label class="mb-1 block text-sm font-medium text-ink-700">飞书 Webhook</label>
          <a-input v-model:value="form.feishuWebhookUrl" placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." />
        </div>
        <div class="lg:col-span-2">
          <label class="mb-1 block text-sm font-medium text-ink-700">飞书签名密钥（可选）</label>
          <a-input-password v-model:value="form.feishuWebhookSecret" placeholder="留空表示不修改" autocomplete="off" />
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <a-button type="primary" :loading="saving" @click="submitCredentials">保存我的密钥</a-button>
        <a-button @click="clearForm">清空表单</a-button>
        <span class="app-muted self-center text-sm">接口只返回脱敏尾号和“已配置/未配置”状态，不回显完整密钥。</span>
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
          <p class="app-muted mt-1">接口地址：{{ settings?.deepseek.baseUrl || '默认' }}</p>
          <p class="app-muted mt-1">模型：{{ settings?.deepseek.model || '未设置' }}</p>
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
          <p class="app-muted mt-1">机器人名称：{{ settings?.feishu.botName || '未设置' }}</p>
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
      <h3 class="mb-3 text-sm font-semibold text-ink-900">使用说明</h3>
      <ol class="list-decimal space-y-2 pl-5 text-sm leading-6 text-ink-700">
        <li>每个账号需要注册或登录，注册后可在此页填写自己的 DeepSeek / 飞书凭证。</li>
        <li>密钥加密保存在服务端 SQLite 数据库的 <code>credentials</code> 表中，不写入浏览器，不返回完整值，也不需要管理令牌。</li>
        <li>DeepSeek 使用兼容 OpenAI Chat Completions 的地址和模型名；飞书填写目标群自定义机器人 Webhook。</li>
        <li>bootstrap 账号可继承初始 <code>backend/.env</code> 中的值；新注册账号必须填写自己的密钥。</li>
        <li>不要把密钥发在聊天、截图或公开仓库里；如已泄露请及时轮换。</li>
      </ol>
    </section>
  </div>
</template>
