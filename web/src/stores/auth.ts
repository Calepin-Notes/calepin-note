import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AuthUser, LoginInput, RegisterInput } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { setLocale } from '@/i18n'

/**
 * Signed-in user, fed by GET /api/auth/me and updated by login/logout.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)

  const isAuthenticated = computed(() => user.value !== null)

  function setUser(next: AuthUser | null) {
    user.value = next
    if (next) {
      setLocale(next.locale)
    }
  }

  /**
   * Loads the current session once. A 401 simply means "signed out".
   */
  async function load(): Promise<void> {
    if (loaded.value) {
      return
    }
    try {
      setUser(await authApi.me())
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error
      }
      setUser(null)
    } finally {
      loaded.value = true
    }
  }

  async function login(input: LoginInput) {
    setUser(await authApi.login(input))
  }

  async function register(input: RegisterInput) {
    setUser(await authApi.register(input))
  }

  async function verifyEmail(token: string) {
    const verified = await authApi.verifyEmail({ token })
    if (user.value?.id === verified.id) {
      setUser(verified)
    }
  }

  async function logout() {
    await authApi.logout()
    setUser(null)
  }

  return { user, loaded, isAuthenticated, load, login, register, verifyEmail, logout }
})
