<script setup lang="ts">
import { message } from 'ant-design-vue'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toErrorMessage } from '@/api/request'
import { useAuthStore } from '@/stores/auth'

type AuthMode = 'login' | 'register'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const mode = ref<AuthMode>('login')
const loading = ref(false)
const error = ref('')
const form = reactive({ email: '', password: '', confirmPassword: '' })

function safeRedirect(): string {
  const target = route.query.redirect
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) return '/dashboard'
  return target
}

function switchMode(next: AuthMode): void {
  mode.value = next
  error.value = ''
  form.confirmPassword = ''
}

async function submit(): Promise<void> {
  if (!form.email.trim() || !form.password) {
    error.value = '请填写邮箱和密码'
    return
  }
  if (mode.value === 'register' && form.password !== form.confirmPassword) {
    error.value = '两次输入的密码不一致'
    return
  }

  loading.value = true
  error.value = ''
  try {
    const credentials = { email: form.email.trim(), password: form.password }
    if (mode.value === 'register') {
      await auth.signUp(credentials)
      message.success('注册成功，已自动登录')
    } else {
      await auth.signIn(credentials)
      message.success('登录成功')
    }
    form.password = ''
    form.confirmPassword = ''
    await router.replace(safeRedirect())
  } catch (caught) {
    error.value = toErrorMessage(caught)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-ink-50 px-4 py-10">
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500 text-base font-bold text-white">
          AI
        </div>
        <h1 class="mt-3 text-2xl font-semibold text-ink-900">公文智能工作流</h1>
        <p class="app-muted mt-1">登录后使用你自己的密钥、工作流和执行记录</p>
      </div>

      <div class="app-card p-6">
        <a-tabs :active-key="mode" @change="switchMode($event as AuthMode)">
          <a-tab-pane key="login" tab="登录" />
          <a-tab-pane key="register" tab="注册" />
        </a-tabs>

        <a-alert v-if="error" type="error" show-icon closable class="mb-4" :message="error" @close="error = ''" />

        <form class="space-y-4" @submit.prevent="submit">
          <div>
            <label class="mb-1 block text-sm font-medium text-ink-700" for="email">邮箱</label>
            <a-input id="email" v-model:value="form.email" type="email" autocomplete="email" placeholder="you@example.com" />
          </div>
          <div>
            <label class="mb-1 block text-sm font-medium text-ink-700" for="password">密码</label>
            <a-input-password
              id="password"
              v-model:value="form.password"
              autocomplete="current-password"
              placeholder="至少 8 个字符"
            />
          </div>
          <div v-if="mode === 'register'">
            <label class="mb-1 block text-sm font-medium text-ink-700" for="confirm-password">确认密码</label>
            <a-input-password
              id="confirm-password"
              v-model:value="form.confirmPassword"
              autocomplete="new-password"
              placeholder="再次输入密码"
            />
          </div>
          <a-button type="primary" html-type="submit" block :loading="loading">
            {{ mode === 'register' ? '注册并登录' : '登录' }}
          </a-button>
        </form>

        <p class="app-muted mt-4 text-center text-xs leading-5">
          首次启动时，管理员密码保存在 <code>backend/data/bootstrap-credentials.json</code>；也可通过
          <code>BOOTSTRAP_EMAIL</code> 和 <code>BOOTSTRAP_PASSWORD</code> 指定。
        </p>
      </div>
    </div>
  </div>
</template>
