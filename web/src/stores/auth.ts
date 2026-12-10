import { computed, onScopeDispose, ref, watch } from 'vue'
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
import {
  applyAccountPreferences,
  hasAccountPreferences,
  readPendingAccountUpdate,
  sameAccountPreferences,
  writePendingAccountUpdate,
  type AccountPreferences,
} from '@/helpers/account_update'
import { themeFamilyToRecord } from '@/helpers/theme'
import { useTheme } from '@/composables/useTheme'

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

  const theme = useTheme()

  /**
   * The profile shown is the server's with the preferences still to record
   * applied over it. The color theme (SPEC §8.9) belongs to the account:
   * the account's choice becomes the device's; an account that never chose
   * takes the device's theme when it is not the default (accounts older
   * than this setting keep the theme of their first device).
   */
  function setUser(next: AuthUser | null) {
    if (!next) {
      user.value = null
      writeCachedUser(localStorage, null)
      return
    }
    let pending = readPendingAccountUpdate(localStorage, next.id)
    if (next.theme === null && pending.theme === undefined) {
      const family = themeFamilyToRecord(null, theme.family.value)
      if (family) {
        pending = { ...pending, theme: family }
        writePendingAccountUpdate(localStorage, next.id, pending)
      }
    }
    const shown = applyAccountPreferences(next, pending)
    user.value = shown
    writeCachedUser(localStorage, shown)
    setPendingLogout(localStorage, false)
    setLocale(shown.locale)
    if (shown.theme) theme.setFamily(shown.theme)
    void recordTimeZone(shown)
    if (hasAccountPreferences(pending)) void recordPreferences()
  }

  /**
   * Changes account preferences: shown at once, kept on the device and
   * recorded on the server as soon as it answers (at once when online).
   */
  function updatePreferences(preferences: AccountPreferences): void {
    const current = user.value
    if (!current) return
    const pending = { ...readPendingAccountUpdate(localStorage, current.id), ...preferences }
    writePendingAccountUpdate(localStorage, current.id, pending)
    user.value = applyAccountPreferences(current, pending)
    writeCachedUser(localStorage, user.value)
    void recordPreferences()
  }

  let recording: Promise<void> | null = null

  /**
   * Sends the waiting preferences, one request at a time, until none is
   * left. Offline, they wait for the next sign-in, page load or return of
   * the network; a validation refusal (the server will never take them)
   * drops them.
   */
  function recordPreferences(): Promise<void> {
    recording ??= sendPreferences().finally(() => {
      recording = null
    })
    return recording
  }

  async function sendPreferences(): Promise<void> {
    let updated: AuthUser | null = null
    for (;;) {
      const id = user.value?.id
      if (!id) return
      const sent = readPendingAccountUpdate(localStorage, id)
      if (!hasAccountPreferences(sent)) break
      try {
        updated = await accountApi.update(sent)
      } catch (error) {
        // Only a validation refusal is final; anything else (offline, expired
        // session, rate limit, server error) is tried again later.
        if (error instanceof ApiError && error.status === 422) writePendingAccountUpdate(localStorage, id, {})
        return
      }
      // Changed again while the request was away: the newer choice is sent next.
      if (sameAccountPreferences(sent, readPendingAccountUpdate(localStorage, id))) {
        writePendingAccountUpdate(localStorage, id, {})
      }
    }
    if (updated && user.value?.id === updated.id) setUser(updated)
  }

  // The color theme chosen anywhere in the app (picker, command palette) is recorded.
  watch(theme.family, (family) => {
    if (!user.value) return
    const toRecord = themeFamilyToRecord(user.value.theme, family)
    if (toRecord) updatePreferences({ theme: toRecord })
  })

  const onOnline = () => void recordPreferences()
  window.addEventListener('online', onOnline)
  onScopeDispose(() => window.removeEventListener('online', onOnline))

  /** The theme step of the first entry was shown or skipped: never again. */
  function markThemeStepSeen(): void {
    updatePreferences({ themeStepSeen: true })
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
    markThemeStepSeen,
    recordPreferences,
  }
})
