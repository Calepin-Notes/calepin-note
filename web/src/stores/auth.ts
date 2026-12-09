import { computed, onScopeDispose, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AuthUser, LoginInput, RegisterInput } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { accountApi } from '@/api/account'
import { deviceTimeZone, timeZoneToRecord } from '@/helpers/time_zone'
import { ApiError } from '@/api/errors'
import { setLocale } from '@/i18n'
import {
  hasPendingLogout,
  isSessionChangeElsewhere,
  readCachedUser,
  setPendingLogout,
  writeCachedUser,
} from '@/helpers/cached_user'
import { sameEmail } from '@/helpers/email'
import { logoutFailureOutcome } from '@/helpers/logout'
import { withSessionLock } from '@/helpers/session_lock'

/**
 * Closes the server session; never throws. When the server cannot be
 * reached the logout is remembered (device-wide) and sent again later.
 */
async function closeServerSession(): Promise<void> {
  try {
    await authApi.logout()
    setPendingLogout(localStorage, false)
  } catch (error) {
    setPendingLogout(localStorage, logoutFailureOutcome(error) === 'retry')
  }
}

let pendingLogoutRun: Promise<void> | null = null

/**
 * Finishes a logout made offline, if any, once at a time and under the
 * cross-tab session lock. Skipped when someone has signed in since (the
 * cached profile is shared by the tabs): their session must stay open.
 */
function finishPendingLogout(): Promise<void> {
  pendingLogoutRun ??= withSessionLock(async () => {
    if (!hasPendingLogout(localStorage)) return
    if (readCachedUser(localStorage)) {
      setPendingLogout(localStorage, false)
      return
    }
    await closeServerSession()
  }).finally(() => {
    pendingLogoutRun = null
  })
  return pendingLogoutRun
}

// A logout made offline is finished as soon as the network is back. One
// listener for the page, independent of any store instance.
window.addEventListener('online', () => void finishPendingLogout())

/**
 * Signed-in user, fed by GET /api/auth/me and updated by login/logout.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)

  /**
   * Bumped when another tab signs out or signs in as another account: this
   * tab must stop syncing its (now foreign) session and go to the login page.
   */
  const sessionChangedElsewhere = ref(0)

  const isAuthenticated = computed(() => user.value !== null)

  /**
   * The cached profile is shared by the tabs; its `storage` event tells
   * this tab that the session it shows is gone. The user is forgotten in
   * memory only: the storage now holds the other tab's profile.
   */
  function onStorage(event: StorageEvent): void {
    if (!isSessionChangeElsewhere(user.value?.id ?? null, event)) return
    user.value = null
    sessionChangedElsewhere.value += 1
  }
  window.addEventListener('storage', onStorage)
  onScopeDispose(() => window.removeEventListener('storage', onStorage))

  function setUser(next: AuthUser | null) {
    user.value = next
    writeCachedUser(localStorage, next)
    if (next) {
      setPendingLogout(localStorage, false)
      setLocale(next.locale)
      void recordTimeZone(next)
    }
  }

  /**
   * Records the device time zone on the account when it differs (the MCP
   * server writes template dates in it). Best effort: retried at the next
   * sign-in or page load.
   */
  async function recordTimeZone(current: AuthUser): Promise<void> {
    const zone = timeZoneToRecord(current.timeZone, deviceTimeZone())
    if (zone === null) return
    try {
      const updated = await accountApi.update({ timeZone: zone })
      if (user.value?.id === updated.id) setUser(updated)
    } catch {
      // Offline or refused: the account keeps its previous zone for now.
    }
  }

  /**
   * Signs in after closing the session left open by a logout made offline,
   * under the cross-tab session lock. If the server still answers 409
   * E_ALREADY_SIGNED_IN, the open session is adopted only when it is the
   * same account: another account's session is never closed behind its back.
   */
  async function signIn(email: string, request: () => Promise<AuthUser>): Promise<void> {
    await finishPendingLogout()
    await withSessionLock(async () => {
      try {
        setUser(await request())
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'E_ALREADY_SIGNED_IN')) throw error
        const current = await authApi.me()
        if (!sameEmail(current.email, email)) throw error
        setUser(current)
      }
    })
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

  async function verifyEmail(token: string) {
    const verified = await authApi.verifyEmail({ token })
    if (user.value?.id === verified.id) {
      setUser(verified)
    }
  }

  /**
   * Forgets a session the server already closed (expired: 401) or that
   * another account replaced, so the user can sign in again; local data and
   * the outbox stay. The cached profile is cleared only when it is still
   * this user's: another tab's sign-in is left alone.
   */
  function forgetSession(): void {
    const id = user.value?.id
    user.value = null
    if (readCachedUser(localStorage)?.id === id) writeCachedUser(localStorage, null)
  }

  async function logout() {
    await closeServerSession()
    setUser(null)
  }

  return {
    user,
    loaded,
    isAuthenticated,
    sessionChangedElsewhere,
    load,
    login,
    register,
    verifyEmail,
    logout,
    forgetSession,
    finishPendingLogout,
  }
})
