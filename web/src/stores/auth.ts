import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AuthUser, LoginInput, RegisterInput } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { setLocale } from '@/i18n'
import { hasPendingLogout, readCachedUser, setPendingLogout, writeCachedUser } from '@/helpers/cached_user'

/**
 * Signed-in user, fed by GET /api/auth/me and updated by login/logout.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)

  const isAuthenticated = computed(() => user.value !== null)

  function setUser(next: AuthUser | null) {
    user.value = next
    writeCachedUser(localStorage, next)
    if (next) {
      setPendingLogout(localStorage, false)
      setLocale(next.locale)
    }
  }

  /**
   * Closes the server session. Offline, the logout is remembered and retried
   * at the next start (the local sign-out happens anyway).
   */
  async function closeServerSession(): Promise<void> {
    try {
      await authApi.logout()
      setPendingLogout(localStorage, false)
    } catch (error) {
      if (!(error instanceof ApiError && error.isNetworkError)) {
        setPendingLogout(localStorage, false)
        throw error
      }
      setPendingLogout(localStorage, true)
    }
  }

  /**
   * Loads the current session once. A 401 means "signed out"; when the
   * server cannot answer (offline), the cached profile keeps the app usable.
   * A logout made offline is finished first.
   */
  async function load(): Promise<void> {
    if (loaded.value) {
      return
    }
    if (hasPendingLogout(localStorage)) {
      await closeServerSession().catch(() => undefined)
      setUser(null)
      loaded.value = true
      return
    }
    try {
      setUser(await authApi.me())
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null)
        return
      }
      const cached = readCachedUser(localStorage)
      if (!cached) {
        throw error
      }
      setUser(cached)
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

  /**
   * Forgets a session the server already closed (expired: 401), so the
   * user can sign in again; local data and the outbox stay.
   */
  function forgetSession(): void {
    setUser(null)
  }

  async function logout() {
    await closeServerSession()
    setUser(null)
  }

  return { user, loaded, isAuthenticated, load, login, register, verifyEmail, logout, forgetSession }
})
