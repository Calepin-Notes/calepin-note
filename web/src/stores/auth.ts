import { computed, onScopeDispose, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { isLocale, mergeAssistantSettings } from '@calepin/shared'
import type {
  AssistantAccountSettings,
  AuthUser,
  LoginInput,
  RegisterInput,
  TwoFactorChallengeResponse,
  TwoFactorCodeInput,
  UpdateAccountInput,
} from '@calepin/shared'
import { authApi } from '@/api/auth'
import { missingFromAccount } from '@/helpers/assistant_settings'
import { accountApi } from '@/api/account'
import { accountDeletionApi } from '@/api/account_deletion'
import { pendingDeletionPurgeAt } from '@/helpers/account_deletion'
import { deviceTimeZone, timeZoneToRecord } from '@/helpers/time_zone'
import { ApiError } from '@/api/errors'
import { i18n, setLocale } from '@/i18n'
import {
  hasPendingLogout,
  isSessionChangeElsewhere,
  readCachedUser,
  setPendingLogout,
  writeCachedUser,
} from '@/helpers/cached_user'
import { sameEmail } from '@/helpers/email'
import { isTwoFactorChallenge } from '@/helpers/two_factor'
import { logoutFailureOutcome } from '@/helpers/logout'
import { withSessionLock } from '@/helpers/session_lock'
import {
  adoptsDeviceTheme,
  applyAccountPreferences,
  hasAccountPreferences,
  readThemeOwner,
  writeThemeOwner,
  readPendingAccountUpdate,
  sameAccountPreferences,
  writePendingAccountUpdate,
  type AccountPreferences,
} from '@/helpers/account_update'
import { parseThemeFamily, themeFamilyStorageKey, themeFamilyToRecord } from '@/helpers/theme'
import { useTheme } from '@/composables/useTheme'
import { defaultThemeFamily, type ThemeFamily } from '@calepin/shared/brand'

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

/** Pause after the last change of the assistant's settings before they are sent. */
const assistantSettingsDelayMs = 1000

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
 * How a sign-in request ended: a session, the second step still to pass,
 * or no session because the account waits for its purge (`pendingDeletion`).
 */
export type SignInOutcome = 'signed-in' | 'two-factor' | 'pending-deletion'

/** A sign-in refused because the account is deleted: whose, and when it is purged. */
export interface PendingDeletion {
  email: string
  /** ISO 8601 date-time of the purge. */
  purgeAt: string
}

/** The body of a password change: the new password, proven by the current one. */
export type ChangePasswordInput = Required<Pick<UpdateAccountInput, 'currentPassword' | 'password'>>

/** The body of an e-mail change request: the new address, proven by the current password. */
export type EmailChangeInput = Required<Pick<UpdateAccountInput, 'currentPassword' | 'email'>>

/**
 * Signed-in user, fed by GET /api/auth/me and updated by login/logout.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)

  /**
   * Bumped when the session shown is over without the user asking: another
   * tab signed out or signed in as another account, or the server refused
   * the profile shown from the device (`load`). This tab must stop syncing
   * its (now foreign) session and go to the login page.
   */
  const sessionChangedElsewhere = ref(0)

  const isAuthenticated = computed(() => user.value !== null)

  /**
   * The last sign-in was refused because the account waits for its purge:
   * the login page offers to cancel the deletion (`restoreAccount`).
   */
  const pendingDeletion = ref<PendingDeletion | null>(null)

  /**
   * The cached profile is shared by the tabs; its `storage` event tells
   * this tab that the session it shows is gone. The user is forgotten in
   * memory only: the storage now holds the other tab's profile. A color
   * theme picked in another tab shows here too (issue #130).
   */
  function onStorage(event: StorageEvent): void {
    if (event.key === themeFamilyStorageKey && event.newValue !== null) {
      // The value now, not the event's: a newer one may already be there.
      adoptTheme(parseThemeFamily(localStorage.getItem(themeFamilyStorageKey)))
      return
    }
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
   * the account's choice becomes the device's. An account without a theme
   * shows the default, except one older than the setting on a device that
   * was its own: it keeps that device's theme, recorded once (Calepin
   * included), so that no other device changes it afterwards.
   */
  function setUser(next: AuthUser | null) {
    if (!next) {
      user.value = null
      writeCachedUser(localStorage, null)
      return
    }
    const shown = showUser(next)
    void recordTimeZone(shown)
    if (hasAccountPreferences(readPendingAccountUpdate(localStorage, next.id))) void recordPreferences()
  }

  /** The part of `setUser` that stays on the device: nothing is sent to the server. */
  function showUser(next: AuthUser): AuthUser {
    let pending = readPendingAccountUpdate(localStorage, next.id)
    if (next.theme === null && pending.theme === undefined) {
      if (adoptsDeviceTheme(next, readThemeOwner(localStorage))) {
        pending = { ...pending, theme: theme.family.value }
        writePendingAccountUpdate(localStorage, next.id, pending)
      } else {
        theme.setFamily(defaultThemeFamily)
      }
    }
    writeThemeOwner(localStorage, next.id)
    const shown = applyAccountPreferences(next, pending)
    user.value = shown
    writeCachedUser(localStorage, shown)
    setPendingLogout(localStorage, false)
    setLocale(shown.locale)
    if (shown.theme) theme.setFamily(shown.theme)
    return shown
  }

  /**
   * Changes account preferences: shown at once, kept on the device and
   * recorded on the server as soon as it answers (at once when online).
   * `delayMs` waits for the end of what is being typed; kept on the device
   * meanwhile, the change is sent at the next start if the app closes.
   */
  function updatePreferences(preferences: AccountPreferences, delayMs = 0): void {
    const current = user.value
    if (!current) return
    const pending = { ...readPendingAccountUpdate(localStorage, current.id), ...preferences }
    writePendingAccountUpdate(localStorage, current.id, pending)
    user.value = applyAccountPreferences(current, pending)
    writeCachedUser(localStorage, user.value)
    clearTimeout(delayedRecording)
    if (delayMs === 0) void recordPreferences()
    else delayedRecording = setTimeout(() => void recordPreferences(), delayMs)
  }

  let delayedRecording: ReturnType<typeof setTimeout> | undefined
  onScopeDispose(() => clearTimeout(delayedRecording))

  /**
   * Changes the settings of the AI assistant the account keeps (SPEC §9),
   * typed one letter at a time. Only the fields changed are sent, with those
   * still waiting: what another device changed meanwhile stays.
   */
  function updateAssistantSettings(
    change: AssistantAccountSettings,
    delayMs = assistantSettingsDelayMs
  ): void {
    const id = user.value?.id
    if (!id) return
    const waiting = readPendingAccountUpdate(localStorage, id).assistantSettings
    updatePreferences({ assistantSettings: mergeAssistantSettings(waiting, change) }, delayMs)
  }

  /**
   * Gives the account of `userId` what its device chose before the settings
   * followed the account (issue #134), leaving what the account already has:
   * the server is asked first, as the profile shown may be an older one.
   * Best effort: tried again the next time the app opens.
   */
  async function offerAssistantSettings(userId: string, own: AssistantAccountSettings): Promise<void> {
    await sessionCheck
    if (user.value?.id !== userId) return
    const profile = await authApi.me().catch(() => null)
    // Another account signed in meanwhile, or a server without these settings.
    if (profile?.id !== userId || user.value?.id !== userId) return
    if (profile.assistantSettings === undefined) return
    const known = mergeAssistantSettings(profile.assistantSettings, user.value.assistantSettings ?? {})
    const missing = missingFromAccount(known, own)
    if (missing) updateAssistantSettings(missing, 0)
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
    // Not before the server said whose session it is: they would go to its account.
    if (sessionCheck) await sessionCheck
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
        if (!(error instanceof ApiError && error.status === 422)) return
        // A newer choice made while the request was away is sent on its own.
        if (!sameAccountPreferences(sent, readPendingAccountUpdate(localStorage, id))) continue
        writePendingAccountUpdate(localStorage, id, {})
        await showServerProfile(id)
        return
      }
      // Changed again while the request was away: the newer choice is sent next.
      if (sameAccountPreferences(sent, readPendingAccountUpdate(localStorage, id))) {
        writePendingAccountUpdate(localStorage, id, {})
      }
    }
    if (updated && user.value?.id === updated.id) setUser(updated)
  }

  /**
   * After a refusal, what was shown ahead of the server is undone: the
   * profile and the color theme go back to what the account really has.
   */
  async function showServerProfile(id: string): Promise<void> {
    try {
      const profile = await authApi.me()
      if (user.value?.id !== id || profile.id !== id) return
      user.value = profile
      writeCachedUser(localStorage, profile)
      theme.setFamily(profile.theme ?? defaultThemeFamily)
      setLocale(profile.locale)
    } catch {
      // Unreachable now: the next load answers the account's profile.
    }
  }

  /**
   * Shows a color theme the account already has, or that another tab is
   * recording: it becomes the profile's first, so that the watch below has
   * nothing to send back.
   */
  function adoptTheme(family: ThemeFamily): void {
    if (user.value && themeFamilyToRecord(user.value.theme, family)) {
      user.value = { ...user.value, theme: family }
    }
    theme.setFamily(family)
  }

  let accountRefresh: Promise<void> | null = null
  /** The account changed elsewhere since it was last asked for. */
  let accountOutdated = false

  /**
   * Another device changed the color theme (issue #130), the access of the
   * agents (SPEC §8.7) or the assistant's settings (issue #134): takes those
   * of the account, without a page load. One request at a time, so that an
   * older answer never comes after a newer one.
   */
  function refreshAccount(): Promise<void> {
    accountOutdated = true
    accountRefresh ??= readAccount().finally(() => {
      accountRefresh = null
    })
    return accountRefresh
  }

  async function readAccount(): Promise<void> {
    while (accountOutdated) {
      accountOutdated = false
      // What is on its way may answer a profile older than the change.
      await sessionCheck
      await recording
      const shown = user.value
      if (!shown) return
      const profile = await authApi.me().catch(() => null)
      if (profile?.id !== shown.id || user.value?.id !== shown.id) return
      // Changed here meanwhile: the answer may be older than that change.
      if (user.value !== shown) accountOutdated = true
      else adoptAccount(shown, profile)
    }
  }

  /** Shows what another device changed on the account. */
  function adoptAccount(shown: AuthUser, profile: AuthUser): void {
    // What this device still has to send wins; it then reaches the others.
    const pending = readPendingAccountUpdate(localStorage, shown.id)
    const assistantSettings = pending.assistantSettings
      ? mergeAssistantSettings(profile.assistantSettings, pending.assistantSettings)
      : profile.assistantSettings
    // The plan and its limits go together: without the latter, the app applies those of the free plan.
    const { plan, attachmentLimits, mcpEnabled } = profile
    user.value = { ...shown, plan, attachmentLimits, mcpEnabled, assistantSettings }
    if (!pending.theme) {
      adoptTheme(profile.theme ?? defaultThemeFamily)
    }
    writeCachedUser(localStorage, user.value)
  }

  /**
   * Turns the access of the agents on or off (SPEC §8.7). Unlike the
   * preferences, never shown ahead of the server: someone who cuts the
   * access must know that it is really cut. Throws when the server did not
   * take it (offline included).
   */
  async function setMcpEnabled(enabled: boolean): Promise<void> {
    // The answer of a preference on its way may predate this change.
    await recording
    const updated = await accountApi.update({ mcpEnabled: enabled })
    if (user.value?.id !== updated.id) return
    user.value = { ...user.value, mcpEnabled: updated.mcpEnabled }
    writeCachedUser(localStorage, user.value)
  }

  // The color theme chosen anywhere in the app (picker, command palette) is recorded.
  watch(theme.family, (family) => {
    if (!user.value) return
    const toRecord = themeFamilyToRecord(user.value.theme, family)
    if (toRecord) updatePreferences({ theme: toRecord })
  })

  // The language chosen anywhere in the app (settings, language menu) is
  // recorded on the account: every device and the e-mails then use it.
  watch(i18n.global.locale, (locale) => {
    if (!user.value || !isLocale(locale) || locale === user.value.locale) return
    updatePreferences({ locale })
  })

  const onOnline = () => void recordPreferences()
  window.addEventListener('online', onOnline)
  onScopeDispose(() => window.removeEventListener('online', onOnline))

  /**
   * The theme step of the first entry is over, never to show again. The
   * theme kept is recorded with it, Calepin included: the account has
   * chosen and no device changes its theme behind its back.
   */
  function finishThemeStep(family: ThemeFamily): void {
    updatePreferences({ theme: family, themeStepSeen: true })
  }

  /**
   * The first-launch assistant was finished or skipped (SPEC §8.9): it never
   * opens by itself again, on any device. Recorded like the theme step:
   * shown at once, sent as soon as the server answers.
   */
  function completeOnboarding(): void {
    if (user.value?.onboardingCompleted === true) return
    updatePreferences({ onboardingCompleted: true })
  }

  /** The news of this version of the app were seen, or need not be (SPEC §8.9): on every device. */
  function recordSeenVersion(version: string): void {
    updatePreferences({ lastSeenVersion: version })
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
      // Only the zone is taken from the answer: it may be older than a
      // theme recorded meanwhile, which it must not undo.
      if (user.value?.id !== updated.id) return
      user.value = { ...user.value, timeZone: updated.timeZone }
      writeCachedUser(localStorage, user.value)
    } catch {
      // Offline or refused: the account keeps its previous zone for now.
    }
  }

  /**
   * Signs in after closing the session left open by a logout made offline,
   * under the cross-tab session lock. If the server still answers 409
   * E_ALREADY_SIGNED_IN, the open session is adopted only when it is the
   * same account: another account's session is never closed behind its back.
   * An account with two-factor authentication gets no session from its
   * password alone: the outcome says the second step is due.
   */
  async function signIn(
    email: string,
    request: () => Promise<AuthUser | TwoFactorChallengeResponse>
  ): Promise<SignInOutcome> {
    await finishPendingLogout()
    return withSessionLock(async () => {
      try {
        const answer = await request()
        if (isTwoFactorChallenge(answer)) return 'two-factor'
        setUser(answer)
        pendingDeletion.value = null
      } catch (error) {
        const purgeAt = pendingDeletionPurgeAt(error)
        if (purgeAt) {
          pendingDeletion.value = { email, purgeAt }
          return 'pending-deletion'
        }
        if (!(error instanceof ApiError && error.code === 'E_ALREADY_SIGNED_IN')) throw error
        const current = await authApi.me()
        if (!sameEmail(current.email, email)) throw error
        setUser(current)
      }
      return 'signed-in'
    })
  }

  /** The check of the profile shown from the device, while the server has not answered. */
  let sessionCheck: Promise<void> | null = null

  /**
   * Resolves once the server confirmed or refused the profile shown from
   * the device at startup, or could not be reached; at once otherwise. For
   * what must not act on an outdated profile (first-launch assistant…).
   */
  function whenSessionChecked(): Promise<void> {
    return sessionCheck ?? Promise.resolve()
  }

  /**
   * Asks the server about the profile shown from the device. The answer is
   * ignored when the user signed out meanwhile, and asked again when the
   * profile changed meanwhile: it may be older than that change.
   */
  async function checkSession(): Promise<void> {
    const shown = user.value
    if (!shown) return
    try {
      const profile = await authApi.me()
      if (user.value?.id !== shown.id) return
      if (user.value !== shown) return await checkSession()
      if (profile.id === shown.id) return setUser(profile)
      // The session is another account's: read again once this one is closed.
      loaded.value = false
      endSession()
    } catch (error) {
      if (user.value?.id !== shown.id) return
      const refused = error instanceof ApiError && error.status === 401
      // Unreachable: the app goes on with the profile of the device.
      if (!refused) return setUser(user.value)
      if (user.value !== shown) return checkSession()
      endSession()
    }
  }

  /** The server refused the session shown: this tab leaves it (`sessionChangedElsewhere`). */
  function endSession(): void {
    setUser(null)
    sessionChangedElsewhere.value += 1
  }

  /**
   * Loads the current session once. The profile cached on the device, kept
   * from the sign-in to the sign-out, is shown at once (issue #325: the
   * notes are already there, a slow server must not hide them) and checked
   * behind (`whenSessionChecked`). Without one, the server is asked: a 401
   * means "signed out". A logout made offline is finished first.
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
    const cached = readCachedUser(localStorage)
    if (cached) {
      showUser(cached)
      loaded.value = true
      sessionCheck = checkSession().finally(() => {
        sessionCheck = null
      })
      return
    }
    try {
      setUser(await authApi.me())
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
      setUser(null)
    } finally {
      loaded.value = true
    }
  }

  function login(input: LoginInput): Promise<SignInOutcome> {
    return signIn(input.email, () => authApi.login(input))
  }

  /**
   * Second step of the sign-in of `email`, whose password was just
   * accepted: a code of the authenticator app or a recovery code.
   */
  function completeTwoFactor(email: string, input: TwoFactorCodeInput): Promise<SignInOutcome> {
    return signIn(email, () => authApi.verifyTwoFactor(input))
  }

  /**
   * Cancels the deletion of the account whose sign-in was just refused
   * (« Cancel deletion »), and signs in. The server holds the proof of the
   * credentials in the session for a few minutes; past that it answers
   * `E_ACCOUNT_RESTORE_EXPIRED` and the user signs in again.
   */
  async function restoreAccount(): Promise<void> {
    const pending = pendingDeletion.value
    if (!pending) return
    await signIn(pending.email, () => accountDeletionApi.restore())
  }

  /** Gives up the offer to cancel the deletion (« Back »). */
  function forgetPendingDeletion(): void {
    pendingDeletion.value = null
  }

  /**
   * Gives up the second step (« Back »): the server forgets the accepted
   * password. Best effort, never throws: unreachable, the pending sign-in
   * ends by itself after a few minutes.
   */
  async function cancelTwoFactor(): Promise<void> {
    try {
      await authApi.cancelTwoFactor()
    } catch {
      // Offline or refused: the user goes back to the password all the same.
    }
  }

  /**
   * Two-factor authentication was just turned on or off in the settings:
   * shown at once, then the profile is read again from the server (best
   * effort: the next load answers it otherwise).
   */
  async function setTwoFactorEnabled(enabled: boolean): Promise<void> {
    const current = user.value
    if (!current) return
    user.value = { ...current, twoFactorEnabled: enabled }
    writeCachedUser(localStorage, user.value)
    try {
      const profile = await authApi.me()
      if (user.value?.id === profile.id) setUser(profile)
    } catch {
      // Unreachable now: what was just done is already shown.
    }
  }

  /**
   * Changes the password, proven by the current one (online only). The
   * server signs the account's other sessions out; this one stays open.
   */
  async function changePassword(input: ChangePasswordInput): Promise<void> {
    if (!user.value) return
    setUser(await accountApi.update(input))
  }

  /**
   * Asks to move the account to another address, proven by the current
   * password (online only): a link goes to the new address, and the
   * account keeps its address until the link is opened.
   */
  async function requestEmailChange(input: EmailChangeInput): Promise<void> {
    if (!user.value) return
    setUser(await accountApi.update(input))
  }

  /**
   * Opens the link sent to the new address, signed in or not. A signed-in
   * tab then shows the new address (best effort: the next load answers it).
   */
  async function confirmEmailChange(token: string): Promise<void> {
    await accountApi.confirmEmailChange({ token })
    const id = user.value?.id
    if (!id) return
    try {
      const profile = await authApi.me()
      if (user.value?.id === profile.id) setUser(profile)
    } catch {
      // Unreachable now: the address was changed all the same.
    }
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
    pendingDeletion,
    load,
    whenSessionChecked,
    login,
    completeTwoFactor,
    restoreAccount,
    forgetPendingDeletion,
    cancelTwoFactor,
    setTwoFactorEnabled,
    changePassword,
    requestEmailChange,
    confirmEmailChange,
    register,
    verifyEmail,
    logout,
    forgetSession,
    finishPendingLogout,
    finishThemeStep,
    completeOnboarding,
    recordSeenVersion,
    recordPreferences,
    refreshAccount,
    setMcpEnabled,
    updateAssistantSettings,
    offerAssistantSettings,
  }
})
