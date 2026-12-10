import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  updatePassword,
  type AuthCredentials,
  type AuthUser,
} from '@/api/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const ready = ref(false)
  const isAuthenticated = computed(() => user.value !== null)
  let initialization: Promise<void> | null = null

  async function initialize(): Promise<void> {
    if (ready.value) return
    if (initialization) return initialization

    initialization = (async () => {
      try {
        user.value = await getCurrentUser()
      } catch {
        user.value = null
      } finally {
        ready.value = true
      }
    })()

    try {
      await initialization
    } finally {
      initialization = null
    }
  }

  async function signIn(input: AuthCredentials): Promise<void> {
    user.value = await loginUser(input)
    ready.value = true
  }

  async function signUp(input: AuthCredentials): Promise<void> {
    user.value = await registerUser(input)
    ready.value = true
  }

  function clear(): void {
    user.value = null
    ready.value = true
  }

  async function signOut(): Promise<void> {
    try {
      await logoutUser()
    } finally {
      clear()
    }
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await updatePassword(currentPassword, newPassword)
    clear()
  }

  return { user, ready, isAuthenticated, initialize, signIn, signUp, signOut, clear, changePassword }
})
