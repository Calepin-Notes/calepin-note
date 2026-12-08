import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AuthUser, LoginInput, RegisterInput } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { setLocale } from '@/i18n'
import { hasPendingLogout, readCachedUser, setPendingLogout, writeCachedUser } from '@/helpers/cached_user'
import { sameEmail } from '@/helpers/email'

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
   * at the next start, before the next sign-in and when the network comes
   * back (the local sign-out happens anyway). A 401 means the session is
   * already closed (expired or revoked).
   */
  async function closeServerSession(): Promise<void> {
    try {
      await authApi.logout()
      setPendingLogout(localStorage, false)
    } catch (error) {
      if (error instanceof ApiError && error.isNetworkError) {
        setPendingLogout(localStorage, true)
        return
      }
      setPendingLogout(localStorage, false)
      if (error instanceof ApiError && error.status === 401) return
      throw error
    }
  }

  /**
   * Finishes a logout made offline, if any. Failures are ignored: it is
   * retried later.
   */
  async function finishPendingLogout(): Promise<void> {
    if (!hasPendingLogout(localStorage)) return
    await closeServerSession().catch(() => undefined)
  }

  /**
   * Signs in after closing the session left open by a logout made offline.
   * If the server still answers 409 E_ALREADY_SIGNED_IN, the open session is
   * adopted only when it is the same account: another account's session
   * (e.g. signed in from another tab) is never closed behind its back.
   */
  async function signIn(email: string, request: () => Promise<AuthUser>): Promise<void> {
    await finishPendingLogout()
    try {
      setUser(await request())
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'E_ALREADY_SIGNED_IN')) throw error
      const current = await authApi.me()
      if (!sameEmail(current.email, email)) throw error
      setUser(current)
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
      await finishPendingLogout()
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
    await signIn(input.email, () => authApi.login(input))
  }

  async function register(input: RegisterInput) {
    await signIn(input.email, () => authApi.register(input))
  }

  // A logout made offline is finished as soon as the network is back.
  window.addEventListener('online', () => void finishPendingLogout())

  async function verifyEmail(token: string) {
    const verified = await authApi.verifyEmail({ token })
    if (user.value?.id === verified.id) {
      setUser(verified)
    }
  }

  async function logout() {
    await closeServerSession()
    setUser(null)
  }

  return {
    user,
    loaded,
    isAuthenticated,
    load,
    login,
    register,
    verifyEmail,
    logout,
    finishPendingLogout,
  }
})
