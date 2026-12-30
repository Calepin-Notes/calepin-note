import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { accountApi } from '@/api/account'
import { accountDeletionApi } from '@/api/account_deletion'
import { ApiError, toApiError } from '@/api/errors'
import { i18n } from '@/i18n'
import { useAuthStore } from './auth'
import { deviceTimeZone } from '@/helpers/time_zone'
import { nextTick } from 'vue'
import { resetTheme, useTheme } from '@/composables/useTheme'
import { themeFamilyStorageKey } from '@/helpers/theme'
import {
  pendingAccountUpdateKey,
  readPendingAccountUpdate,
  writePendingAccountUpdate,
  writeThemeOwner,
} from '@/helpers/account_update'
import { readCachedUser, writeCachedUser } from '@/helpers/cached_user'

const user: AuthUser = {
  id: '0190',
  email: 'a@b.test',
  emailVerified: false,
  verificationExempt: false,
  locale: 'fr',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  onboardingCompleted: true,
  lastSeenVersion: null,
  twoFactorEnabled: false,
  mcpEnabled: true,
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

const piniasOfTest: Pinia[] = []

/** A new Pinia, disposed before the next test (its stores keep watching otherwise). */
function trackedPinia(): Pinia {
  const pinia = createPinia()
  piniasOfTest.push(pinia)
  return pinia
}

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  // The stores of the previous test watch the global language: they must stop.
  piniasOfTest.splice(0).map((pinia) => disposePinia(pinia))
  setActivePinia(trackedPinia())
  vi.restoreAllMocks()
  i18n.global.locale.value = 'en'
})

test('loads the current user and applies their language', async () => {
  vi.spyOn(authApi, 'me').mockResolvedValue(user)
  const store = useAuthStore()

  await store.load()

  expect(store.user).toEqual(user)
  expect(store.isAuthenticated).toBe(true)
  expect(i18n.global.locale.value).toBe('fr')
})

test('treats a 401 as signed out, and loads only once', async () => {
  const me = vi.spyOn(authApi, 'me').mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  const store = useAuthStore()

  await store.load()
  await store.load()

  expect(store.isAuthenticated).toBe(false)
  expect(store.loaded).toBe(true)
  expect(me).toHaveBeenCalledTimes(1)
})

test('falls back to the cached profile when the server is unreachable', async () => {
  vi.spyOn(authApi, 'me').mockResolvedValueOnce(user).mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  await useAuthStore().load()
  setActivePinia(trackedPinia())
  const store = useAuthStore()

  await store.load()

  expect(store.user).toEqual(user)
})

test('a 401 clears the cached profile', async () => {
  vi.spyOn(authApi, 'me')
    .mockResolvedValueOnce(user)
    .mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  await useAuthStore().load()
  setActivePinia(trackedPinia())
  await useAuthStore().load()
  setActivePinia(trackedPinia())

  await expect(useAuthStore().load()).resolves.toBeUndefined()

  expect(useAuthStore().user).toBeNull()
})

describe('the profile of the device at startup', () => {
  /** A page load with the profile kept on the device and a server that answers when told. */
  function restartWith(cached: AuthUser = user) {
    writeCachedUser(localStorage, cached)
    let answer: (profile: AuthUser) => void = () => undefined
    let refuse: (error: Error) => void = () => undefined
    const me = vi.spyOn(authApi, 'me').mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          answer = resolve
          refuse = reject
        })
    )
    const store = useAuthStore()
    return {
      store,
      me,
      answer: (profile: AuthUser) => answer(profile),
      refuse: (error: Error) => refuse(error),
    }
  }
  const expired = new ApiError(401, 'E_UNAUTHORIZED_ACCESS')

  test('is shown without waiting for the server, then replaced by its answer', async () => {
    const { store, answer } = restartWith()

    await store.load()
    expect(store.user).toEqual(user)
    expect(store.loaded).toBe(true)

    answer({ ...user, emailVerified: true })
    await store.whenSessionChecked()
    expect(store.user?.emailVerified).toBe(true)
  })

  test('is left when the server says the session is over', async () => {
    const { store, refuse } = restartWith()
    await store.load()

    refuse(expired)
    await store.whenSessionChecked()

    expect(store.user).toBeNull()
    expect(store.sessionChangedElsewhere).toBe(1)
    expect(readCachedUser(localStorage)).toBeNull()
  })

  test('is left, never swapped in place, when the session is of another account', async () => {
    const { store, answer } = restartWith()
    await store.load()

    answer({ ...user, id: 'other' })
    await store.whenSessionChecked()

    expect(store.user).toBeNull()
    expect(store.loaded).toBe(false)
    expect(store.sessionChangedElsewhere).toBe(1)
  })

  test('stays when the server cannot be reached', async () => {
    const { store, refuse } = restartWith()
    await store.load()

    refuse(new ApiError(0, 'E_NETWORK'))
    await store.whenSessionChecked()

    expect(store.user).toEqual(user)
    expect(store.sessionChangedElsewhere).toBe(0)
  })

  test('a late answer never signs in again a user who signed out meanwhile', async () => {
    vi.spyOn(authApi, 'logout').mockResolvedValue(null)
    const { store, answer } = restartWith()
    await store.load()
    await store.logout()

    answer(user)
    await store.whenSessionChecked()

    expect(store.user).toBeNull()
    expect(readCachedUser(localStorage)).toBeNull()
  })

  test('is never shown after a sign-out made offline', async () => {
    const { store, me } = restartWith()
    localStorage.setItem('auth.pendingLogout', '1')
    localStorage.removeItem('auth.user')
    vi.spyOn(authApi, 'logout').mockResolvedValue(null)

    await store.load()

    expect(store.user).toBeNull()
    expect(me).not.toHaveBeenCalled()
  })

  test('sends nothing to the account before the server confirmed it', async () => {
    const update = vi.spyOn(accountApi, 'update').mockResolvedValue({ ...user, theme: 'nord' })
    const { store, answer, me } = restartWith()
    await store.load()
    useTheme().setFamily('nord')
    await nextTick()
    expect(store.user?.theme).toBe('nord')
    expect(update).not.toHaveBeenCalled()

    // Older than the choice: asked again.
    answer(user)
    await vi.waitFor(() => expect(me).toHaveBeenCalledTimes(2))
    answer(user)
    await store.whenSessionChecked()

    await vi.waitFor(() => expect(update).toHaveBeenCalledWith({ theme: 'nord' }))
    expect(store.user?.theme).toBe('nord')
  })

  test('nothing is checked without a profile on the device', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const store = useAuthStore()
    await store.load()

    await expect(store.whenSessionChecked()).resolves.toBeUndefined()
    expect(authApi.me).toHaveBeenCalledOnce()
  })
})

test('rethrows other errors without a cached profile', async () => {
  vi.spyOn(authApi, 'me').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  await expect(useAuthStore().load()).rejects.toBeInstanceOf(ApiError)
})

test('logs in, verifies and logs out', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  vi.spyOn(authApi, 'verifyEmail').mockResolvedValue({ ...user, emailVerified: true })
  vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  const store = useAuthStore()

  await store.login({ email: user.email, password: 'x' })
  await store.verifyEmail('token')
  expect(store.user?.emailVerified).toBe(true)

  await store.logout()
  expect(store.user).toBeNull()
})

test('a login of an account without two-factor authentication opens the session', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const store = useAuthStore()

  const outcome = await store.login({ email: user.email, password: 'x' })

  expect(outcome).toBe('signed-in')
  expect(store.user).toEqual(user)
})

test('a login asking for the second step signs nobody in', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  const store = useAuthStore()

  const outcome = await store.login({ email: user.email, password: 'x' })

  expect(outcome).toBe('two-factor')
  expect(store.user).toBeNull()
  expect(readCachedUser(localStorage)).toBeNull()
})

test('the second step opens the session with the code', async () => {
  const signedIn = { ...user, twoFactorEnabled: true }
  const verify = vi.spyOn(authApi, 'verifyTwoFactor').mockResolvedValue(signedIn)
  const store = useAuthStore()

  await store.completeTwoFactor(user.email, { code: '123456' })

  expect(verify).toHaveBeenCalledExactlyOnceWith({ code: '123456' })
  expect(store.user).toEqual(signedIn)
  expect(readCachedUser(localStorage)).toEqual(signedIn)
})

test('a refused code at the second step signs nobody in', async () => {
  vi.spyOn(authApi, 'verifyTwoFactor').mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))
  const store = useAuthStore()

  await expect(store.completeTwoFactor(user.email, { recoveryCode: 'K7QMX-4TPRD' })).rejects.toMatchObject({
    code: 'E_TWO_FACTOR_INVALID_CODE',
  })

  expect(store.user).toBeNull()
})

const purgeAt = '2027-01-11T10:00:00.000Z'
const pendingDeletionError = () =>
  toApiError(403, { code: 'E_ACCOUNT_PENDING_DELETION', message: 'pending', purgeAt })

test('a login of a deleted account signs nobody in and offers to cancel', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletionError())
  const store = useAuthStore()

  const outcome = await store.login({ email: user.email, password: 'x' })

  expect(outcome).toBe('pending-deletion')
  expect(store.user).toBeNull()
  expect(store.pendingDeletion).toEqual({ email: user.email, purgeAt })
})

test('the second step of a deleted account offers to cancel too', async () => {
  vi.spyOn(authApi, 'verifyTwoFactor').mockRejectedValue(pendingDeletionError())
  const store = useAuthStore()

  const outcome = await store.completeTwoFactor(user.email, { code: '123456' })

  expect(outcome).toBe('pending-deletion')
  expect(store.pendingDeletion?.purgeAt).toBe(purgeAt)
})

test('cancelling the deletion restores the account and opens the session', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletionError())
  const restore = vi.spyOn(accountDeletionApi, 'restore').mockResolvedValue(user)
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  await store.restoreAccount()

  expect(restore).toHaveBeenCalledOnce()
  expect(store.user).toEqual(user)
  expect(store.pendingDeletion).toBeNull()
})

test('cancelling without a refused sign-in does nothing', async () => {
  const restore = vi.spyOn(accountDeletionApi, 'restore')

  await useAuthStore().restoreAccount()

  expect(restore).not.toHaveBeenCalled()
})

test('a refused cancellation keeps nobody signed in', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletionError())
  vi.spyOn(accountDeletionApi, 'restore').mockRejectedValue(new ApiError(401, 'E_ACCOUNT_RESTORE_EXPIRED'))
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  await expect(store.restoreAccount()).rejects.toMatchObject({ code: 'E_ACCOUNT_RESTORE_EXPIRED' })

  expect(store.user).toBeNull()
})

test('giving up the offer to cancel forgets it', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletionError())
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  store.forgetPendingDeletion()

  expect(store.pendingDeletion).toBeNull()
})

test('giving up the second step tells the server', async () => {
  const cancel = vi.spyOn(authApi, 'cancelTwoFactor').mockResolvedValue(null)

  await useAuthStore().cancelTwoFactor()

  expect(cancel).toHaveBeenCalledOnce()
})

test('giving up the second step never fails, even offline', async () => {
  vi.spyOn(authApi, 'cancelTwoFactor').mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  await expect(useAuthStore().cancelTwoFactor()).resolves.toBeUndefined()
})

test('shows two-factor authentication turned on at once, then the profile of the server', async () => {
  const me = vi.spyOn(authApi, 'me').mockResolvedValue(user)
  const store = useAuthStore()
  await store.load()
  let answer: (profile: AuthUser) => void = () => undefined
  me.mockReturnValue(new Promise<AuthUser>((resolve) => (answer = resolve)))

  const done = store.setTwoFactorEnabled(true)

  expect(store.user?.twoFactorEnabled).toBe(true)
  expect(readCachedUser(localStorage)?.twoFactorEnabled).toBe(true)
  answer({ ...user, twoFactorEnabled: true, emailVerified: true })
  await done
  expect(store.user).toEqual({ ...user, twoFactorEnabled: true, emailVerified: true })
})

test('keeps two-factor authentication as just changed when the profile cannot be read again', async () => {
  const me = vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, twoFactorEnabled: true })
  const store = useAuthStore()
  await store.load()
  me.mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  await store.setTwoFactorEnabled(false)

  expect(store.user?.twoFactorEnabled).toBe(false)
  expect(readCachedUser(localStorage)?.twoFactorEnabled).toBe(false)
})

test('changing two-factor authentication without a session does nothing', async () => {
  const me = vi.spyOn(authApi, 'me')
  const store = useAuthStore()

  await store.setTwoFactorEnabled(true)

  expect(store.user).toBeNull()
  expect(me).not.toHaveBeenCalled()
})

test('logs out locally when offline and closes the session at the next start', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const logout = vi.spyOn(authApi, 'logout').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const me = vi.spyOn(authApi, 'me').mockResolvedValue(user)
  await useAuthStore().login({ email: user.email, password: 'x' })

  await useAuthStore().logout()
  expect(useAuthStore().user).toBeNull()
  expect(localStorage.getItem('auth.user')).toBeNull()

  setActivePinia(trackedPinia())
  logout.mockResolvedValue(null)
  await useAuthStore().load()

  expect(logout).toHaveBeenCalledTimes(2)
  expect(me).not.toHaveBeenCalled()
  expect(useAuthStore().user).toBeNull()
  expect(localStorage.getItem('auth.pendingLogout')).toBeNull()
})

test('signs out locally and retries later when the server fails at logout', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  vi.spyOn(authApi, 'logout').mockRejectedValue(new ApiError(503, 'E_UNKNOWN'))
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  await store.logout()

  expect(store.user).toBeNull()
  expect(localStorage.getItem('auth.pendingLogout')).not.toBeNull()
})

test('signs out locally when the CSRF token is stale', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  vi.spyOn(authApi, 'logout').mockRejectedValue(new ApiError(403, 'E_BAD_CSRF_TOKEN'))
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  await store.logout()

  expect(store.user).toBeNull()
  expect(localStorage.getItem('auth.pendingLogout')).toBeNull()
})

test('a new login cancels a pending logout', async () => {
  localStorage.setItem('auth.pendingLogout', '1')
  vi.spyOn(authApi, 'logout').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  vi.spyOn(authApi, 'login').mockResolvedValue(user)

  await useAuthStore().login({ email: user.email, password: 'x' })

  expect(localStorage.getItem('auth.pendingLogout')).toBeNull()
})

test('forgets an expired session without calling the server', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const logout = vi.spyOn(authApi, 'logout')
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  store.forgetSession()

  expect(store.user).toBeNull()
  expect(logout).not.toHaveBeenCalled()
})

test('forgetting a session leaves the profile cached by another tab signed in since', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })
  const other = { ...user, id: '0191', email: 'other@b.test' }
  localStorage.setItem('auth.user', JSON.stringify(other))

  store.forgetSession()

  expect(store.user).toBeNull()
  expect(JSON.parse(localStorage.getItem('auth.user') ?? 'null')).toEqual(other)
})

test('another tab signing in as another account signs this tab out, in memory only', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })
  const other = JSON.stringify({ ...user, id: '0191', email: 'other@b.test' })
  localStorage.setItem('auth.user', other)

  window.dispatchEvent(new StorageEvent('storage', { key: 'auth.user', newValue: other }))

  expect(store.user).toBeNull()
  expect(store.sessionChangedElsewhere).toBe(1)
  expect(localStorage.getItem('auth.user')).toBe(other)
})

test('another tab saving the same user changes nothing', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  window.dispatchEvent(new StorageEvent('storage', { key: 'auth.user', newValue: JSON.stringify(user) }))

  expect(store.user).toEqual(user)
  expect(store.sessionChangedElsewhere).toBe(0)
})

test('treats a 401 on logout as already signed out', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  vi.spyOn(authApi, 'logout').mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  const store = useAuthStore()
  await store.login({ email: user.email, password: 'x' })

  await store.logout()

  expect(store.user).toBeNull()
  expect(localStorage.getItem('auth.pendingLogout')).toBeNull()
})

test('closes the session left by an offline logout before signing in again', async () => {
  localStorage.setItem('auth.pendingLogout', '1')
  const logout = vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  const login = vi.spyOn(authApi, 'login').mockResolvedValue(user)

  await useAuthStore().login({ email: user.email, password: 'x' })

  expect(logout).toHaveBeenCalledTimes(1)
  expect(logout.mock.invocationCallOrder[0]).toBeLessThan(login.mock.invocationCallOrder[0] ?? 0)
  expect(useAuthStore().user).toEqual(user)
})

test('adopts the open session when the server says the same account is already signed in', async () => {
  const logout = vi.spyOn(authApi, 'logout')
  vi.spyOn(authApi, 'register').mockRejectedValue(new ApiError(409, 'E_ALREADY_SIGNED_IN'))
  vi.spyOn(authApi, 'me').mockResolvedValue(user)

  await useAuthStore().register({ email: 'A@B.test', password: 'x', locale: 'en' })

  expect(logout).not.toHaveBeenCalled()
  expect(useAuthStore().user).toEqual(user)
})

test('never closes the session of another account signed in in this browser', async () => {
  const logout = vi.spyOn(authApi, 'logout')
  vi.spyOn(authApi, 'login').mockRejectedValue(new ApiError(409, 'E_ALREADY_SIGNED_IN'))
  vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, email: 'other@b.test' })

  await expect(useAuthStore().login({ email: user.email, password: 'x' })).rejects.toMatchObject({
    code: 'E_ALREADY_SIGNED_IN',
  })

  expect(logout).not.toHaveBeenCalled()
  expect(useAuthStore().user).toBeNull()
})

test('finishes an offline logout when the network comes back', async () => {
  const logout = vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  useAuthStore()
  localStorage.setItem('auth.pendingLogout', '1')

  window.dispatchEvent(new Event('online'))
  await vi.waitFor(() => expect(localStorage.getItem('auth.pendingLogout')).toBeNull())

  expect(logout).toHaveBeenCalled()
})

test('a pending logout never closes the session of someone who signed in since', async () => {
  const logout = vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  localStorage.setItem('auth.pendingLogout', '1')
  await useAuthStore().login({ email: user.email, password: 'x' })
  logout.mockClear()
  localStorage.setItem('auth.pendingLogout', '1')

  window.dispatchEvent(new Event('online'))
  await vi.waitFor(() => expect(localStorage.getItem('auth.pendingLogout')).toBeNull())

  expect(logout).not.toHaveBeenCalled()
})

test('sends a pending logout once even when asked twice at the same time', async () => {
  const logout = vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  localStorage.setItem('auth.pendingLogout', '1')

  window.dispatchEvent(new Event('online'))
  await useAuthStore().load()

  expect(logout).toHaveBeenCalledTimes(1)
})

test('records the device time zone on the account when it differs', async () => {
  const zone = deviceTimeZone()
  if (zone === null) return
  vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, timeZone: 'Pacific/Kiritimati' })
  const update = vi.spyOn(accountApi, 'update').mockResolvedValue({ ...user, timeZone: zone })
  const store = useAuthStore()

  await store.load()
  await vi.waitFor(() => expect(store.user?.timeZone).toBe(zone))

  expect(update).toHaveBeenCalledExactlyOnceWith({ timeZone: zone })
})

test('records nothing when the account has the device time zone', async () => {
  vi.spyOn(authApi, 'me').mockResolvedValue(user)
  const update = vi.spyOn(accountApi, 'update')
  const store = useAuthStore()

  await store.load()

  expect(update).not.toHaveBeenCalled()
})

/** An account older than the theme setting: past the theme step, without a theme. */
const olderAccount: AuthUser = { ...user, theme: null }

describe('color theme of the account', () => {
  const user = olderAccount

  /** The server as the account API: answers the profile with the input applied. */
  function fakeAccount(profile: AuthUser = user) {
    let current = profile
    return vi.spyOn(accountApi, 'update').mockImplementation((input) => {
      current = {
        ...current,
        theme: input.theme ?? current.theme,
        themeStepSeen: current.themeStepSeen || input.themeStepSeen === true,
        onboardingCompleted: current.onboardingCompleted || input.onboardingCompleted === true,
      }
      return Promise.resolve(current)
    })
  }

  const settle = async () => {
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve))
  }

  test("shows the account's theme on this device at sign-in", async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'nord' })
    const update = fakeAccount()

    await useAuthStore().load()
    await settle()

    expect(useTheme().family.value).toBe('nord')
    expect(document.documentElement.dataset.theme).toBe('nord-light')
    expect(update).not.toHaveBeenCalled()
  })

  test("replaces the device's theme with the account's", async () => {
    localStorage.setItem(themeFamilyStorageKey, JSON.stringify('graphite'))
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'calepin' })
    const update = fakeAccount()

    await useAuthStore().load()
    await settle()

    expect(useTheme().family.value).toBe('calepin')
    expect(update).not.toHaveBeenCalled()
  })

  test("gives the device's theme to an older account whose device it was", async () => {
    localStorage.setItem(themeFamilyStorageKey, JSON.stringify('graphite'))
    writeThemeOwner(localStorage, user.id)
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()

    await store.load()
    await settle()

    expect(update).toHaveBeenCalledWith({ theme: 'graphite' })
    expect(store.user?.theme).toBe('graphite')
    expect(useTheme().family.value).toBe('graphite')
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
  })

  test('keeps the theme of a device set before the setting existed, Calepin included', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()

    await store.load()
    await settle()

    // Recorded once: another device cannot change the account's theme afterwards.
    expect(update).toHaveBeenCalledWith({ theme: 'calepin' })
    expect(store.user?.theme).toBe('calepin')
  })

  test('never gives an account the theme another user left on the device', async () => {
    localStorage.setItem(themeFamilyStorageKey, JSON.stringify('gruvbox'))
    writeThemeOwner(localStorage, 'someone-else')
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()

    await store.load()
    await settle()

    expect(update).not.toHaveBeenCalled()
    expect(store.user?.theme).toBeNull()
    expect(useTheme().family.value).toBe('calepin')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  test('starts a new account with Calepin whatever the device showed', async () => {
    localStorage.setItem(themeFamilyStorageKey, JSON.stringify('gruvbox'))
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, themeStepSeen: false })
    const update = fakeAccount({ ...user, themeStepSeen: false })
    const store = useAuthStore()

    await store.load()
    await settle()

    expect(update).not.toHaveBeenCalled()
    expect(store.user?.theme).toBeNull()
    expect(useTheme().family.value).toBe('calepin')
  })

  test('the next user of the browser does not inherit the theme of the one who signed out', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'gruvbox' })
    vi.spyOn(authApi, 'logout').mockResolvedValue(null)
    const store = useAuthStore()
    await store.load()
    await store.logout()
    const other: AuthUser = { ...user, id: 'other', email: 'b@b.test' }
    vi.spyOn(authApi, 'login').mockResolvedValue(other)
    const update = fakeAccount(other)

    await store.login({ email: other.email, password: 'x' })
    await settle()

    expect(update).not.toHaveBeenCalled()
    expect(store.user?.theme).toBeNull()
    expect(useTheme().family.value).toBe('calepin')
  })

  test('records a theme chosen anywhere in the app', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('catppuccin')
    await settle()

    expect(update).toHaveBeenCalledWith({ theme: 'catppuccin' })
    expect(store.user?.theme).toBe('catppuccin')
    expect(readCachedUser(localStorage)?.theme).toBe('catppuccin')
  })

  test('records going back to Calepin', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'nord' })
    const update = fakeAccount({ ...user, theme: 'nord' })
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('calepin')
    await settle()

    expect(update).toHaveBeenCalledWith({ theme: 'calepin' })
    expect(store.user?.theme).toBe('calepin')
  })

  test('records nothing while signed out', async () => {
    vi.spyOn(authApi, 'me').mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
    const update = fakeAccount()
    await useAuthStore().load()

    useTheme().setFamily('gruvbox')
    await settle()

    expect(update).not.toHaveBeenCalled()
    expect(Object.keys(localStorage).filter((key) => key.startsWith('account.pendingUpdate'))).toEqual([])
  })

  test('keeps a theme chosen offline and records it at the next load', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('solarized')
    await settle()

    expect(store.user?.theme).toBe('solarized')
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({ theme: 'solarized' })

    // Next start: the server still has no theme; the device's choice wins and is sent.
    update.mockRestore()
    const online = fakeAccount()
    setActivePinia(trackedPinia())
    const restarted = useAuthStore()
    await restarted.load()
    await settle()

    expect(online).toHaveBeenCalledWith({ theme: 'solarized' })
    expect(restarted.user?.theme).toBe('solarized')
    expect(useTheme().family.value).toBe('solarized')
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
  })

  test('sends what waits when the network comes back', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
    const store = useAuthStore()
    await store.load()
    useTheme().setFamily('nord')
    await settle()
    update.mockRestore()
    const online = fakeAccount()

    window.dispatchEvent(new Event('online'))
    await settle()

    expect(online).toHaveBeenCalledWith({ theme: 'nord' })
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
  })

  test('completing the first-launch assistant shows at once and is recorded on the account', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, onboardingCompleted: false })
    const update = fakeAccount({ ...user, onboardingCompleted: false })
    const store = useAuthStore()
    await store.load()

    store.completeOnboarding()
    expect(store.user?.onboardingCompleted).toBe(true)
    await settle()

    expect(update).toHaveBeenCalledWith({ onboardingCompleted: true })
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
    expect(readCachedUser(localStorage)).toMatchObject({ onboardingCompleted: true })
  })

  test('a completion made offline waits on the device and survives the stale profile', async () => {
    const stale = { ...user, onboardingCompleted: false }
    vi.spyOn(authApi, 'me').mockResolvedValue(stale)
    const update = vi.spyOn(accountApi, 'update').mockRejectedValue(new TypeError('offline'))
    const store = useAuthStore()
    await store.load()

    store.completeOnboarding()
    await settle()

    // The older account also records the theme of its device, in the same request.
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ onboardingCompleted: true }))
    expect(readPendingAccountUpdate(localStorage, user.id)).toMatchObject({ onboardingCompleted: true })
    expect(store.user?.onboardingCompleted).toBe(true)
  })

  test('an account that completed the assistant records nothing more', async () => {
    const update = fakeAccount()
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const store = useAuthStore()
    await store.load()
    await settle()
    update.mockClear()

    store.completeOnboarding()
    await settle()

    expect(update).not.toHaveBeenCalled()
  })

  test('undoes on screen what the server refuses for good', async () => {
    const account: AuthUser = { ...user, theme: 'graphite', themeStepSeen: false }
    vi.spyOn(authApi, 'me').mockResolvedValue(account)
    vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(422, 'E_VALIDATION_ERROR'))
    const store = useAuthStore()
    await store.load()

    store.finishThemeStep('nord')
    expect(store.user?.themeStepSeen).toBe(true)
    await settle()

    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
    expect(store.user).toEqual(account)
    expect(readCachedUser(localStorage)).toEqual(account)
    expect(useTheme().family.value).toBe('graphite')
  })

  test('still sends a choice made while a refused request was away', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'graphite' })
    let refuse: (error: ApiError) => void = () => undefined
    const update = vi
      .spyOn(accountApi, 'update')
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (refuse = reject)))
      .mockImplementation((input) => Promise.resolve({ ...user, theme: input.theme ?? 'graphite' }))
    const store = useAuthStore()
    await store.load()
    useTheme().setFamily('nord')
    await nextTick()

    useTheme().setFamily('gruvbox')
    await nextTick()
    refuse(new ApiError(422, 'E_VALIDATION_ERROR'))
    await settle()

    expect(update).toHaveBeenLastCalledWith({ theme: 'gruvbox' })
    expect(store.user?.theme).toBe('gruvbox')
    expect(useTheme().family.value).toBe('gruvbox')
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({})
  })

  test.each([
    [401, 'E_UNAUTHORIZED_ACCESS'],
    [429, 'E_TOO_MANY_REQUESTS'],
    [500, 'E_UNKNOWN'],
  ])('keeps what waits when the server answers %i', async (status, code) => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(status, code))
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('nord')
    await settle()

    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({ theme: 'nord' })
  })

  test('sends the last of two quick choices', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('nord')
    await nextTick()
    useTheme().setFamily('gruvbox')
    await settle()

    expect(update).toHaveBeenLastCalledWith({ theme: 'gruvbox' })
    expect(store.user?.theme).toBe('gruvbox')
    expect(useTheme().family.value).toBe('gruvbox')
  })

  test("never applies another user's waiting preferences", async () => {
    writePendingAccountUpdate(localStorage, 'someone-else', { theme: 'gruvbox' })
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, theme: 'graphite' })
    const update = fakeAccount()
    const store = useAuthStore()

    await store.load()
    await settle()

    expect(store.user?.theme).toBe('graphite')
    expect(update).not.toHaveBeenCalled()
    expect(readPendingAccountUpdate(localStorage, 'someone-else')).toEqual({ theme: 'gruvbox' })
  })

  test('finishes the theme step at once and records the theme kept with it', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, themeStepSeen: false })
    const update = fakeAccount({ ...user, themeStepSeen: false })
    const store = useAuthStore()
    await store.load()

    store.finishThemeStep('calepin')

    expect(store.user?.themeStepSeen).toBe(true)
    expect(store.user?.theme).toBe('calepin')
    await settle()
    expect(update).toHaveBeenCalledWith({ theme: 'calepin', themeStepSeen: true })
    expect(store.user?.themeStepSeen).toBe(true)
  })

  test('does nothing when finishing the step while signed out', () => {
    const update = fakeAccount()

    useAuthStore().finishThemeStep('nord')

    expect(update).not.toHaveBeenCalled()
  })

  test("keeps a user's waiting preferences while another account uses the browser", async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, themeStepSeen: false })
    const offline = vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
    vi.spyOn(authApi, 'logout').mockResolvedValue(null)
    const store = useAuthStore()
    await store.load()
    store.finishThemeStep('nord')
    await settle()
    await store.logout()
    offline.mockRestore()
    const other: AuthUser = { ...user, id: 'other', email: 'b@b.test', theme: 'graphite' }
    fakeAccount(other)
    vi.spyOn(authApi, 'login').mockResolvedValue(other)
    await store.login({ email: other.email, password: 'x' })
    useTheme().setFamily('gruvbox')
    await settle()

    expect(localStorage.getItem(pendingAccountUpdateKey(user.id))).not.toBeNull()
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({ theme: 'nord', themeStepSeen: true })
  })

  test('a late answer to the time zone request never undoes the theme nor the theme step', async () => {
    const zone = deviceTimeZone()
    if (!zone) return
    const stale: AuthUser = {
      ...user,
      timeZone: 'Pacific/Kiritimati',
      theme: 'graphite',
      themeStepSeen: false,
    }
    vi.spyOn(authApi, 'me').mockResolvedValue(stale)
    let answerZone: (profile: AuthUser) => void = () => undefined
    vi.spyOn(accountApi, 'update').mockImplementation((input) =>
      input.timeZone
        ? new Promise((resolve) => (answerZone = resolve))
        : Promise.resolve({ ...stale, theme: input.theme ?? stale.theme, themeStepSeen: true })
    )
    const store = useAuthStore()
    await store.load()
    store.finishThemeStep('nord')
    await settle()

    // Built from the row read before the theme was recorded.
    answerZone({ ...stale, timeZone: zone })
    await settle()

    expect(store.user?.timeZone).toBe(zone)
    expect(store.user?.theme).toBe('nord')
    expect(store.user?.themeStepSeen).toBe(true)
    expect(useTheme().family.value).toBe('nord')
    expect(readCachedUser(localStorage)).toMatchObject({ theme: 'nord', themeStepSeen: true, timeZone: zone })
  })
})

describe('account settings', () => {
  const settle = async () => {
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve))
  }

  test("shows the account's language at sign-in", async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, locale: 'fr' })

    await useAuthStore().load()

    expect(i18n.global.locale.value).toBe('fr')
  })

  test('records a language chosen anywhere in the app', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockResolvedValue({ ...user, locale: 'en' })
    const store = useAuthStore()
    await store.load()

    i18n.global.locale.value = 'en'
    await settle()

    expect(update).toHaveBeenCalledWith({ locale: 'en' })
    expect(store.user?.locale).toBe('en')
    expect(readCachedUser(localStorage)?.locale).toBe('en')
  })

  test('records no language while signed out', async () => {
    vi.spyOn(authApi, 'me').mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
    const update = vi.spyOn(accountApi, 'update')
    await useAuthStore().load()

    i18n.global.locale.value = 'fr'
    await settle()

    expect(update).not.toHaveBeenCalled()
  })

  test('keeps a language chosen offline and records it later', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
    const store = useAuthStore()
    await store.load()

    i18n.global.locale.value = 'en'
    await settle()

    expect(update).toHaveBeenCalledWith({ locale: 'en' })
    expect(readPendingAccountUpdate(localStorage, user.id)).toEqual({ locale: 'en' })
    expect(store.user?.locale).toBe('en')
  })

  test('goes back to the account language when the server refuses it for good', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(422, 'E_VALIDATION_ERROR'))
    const store = useAuthStore()
    await store.load()

    i18n.global.locale.value = 'en'
    await vi.waitFor(() => expect(i18n.global.locale.value).toBe('fr'))

    expect(store.user?.locale).toBe('fr')
  })

  test('changes the password with the current one', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockResolvedValue(user)
    const store = useAuthStore()
    await store.load()

    await store.changePassword({ currentPassword: 'old-password', password: 'new-password-1' })

    expect(update).toHaveBeenCalledWith({ currentPassword: 'old-password', password: 'new-password-1' })
    expect(store.user?.id).toBe(user.id)
  })

  test('asks for an e-mail change and keeps the current address', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = vi.spyOn(accountApi, 'update').mockResolvedValue(user)
    const store = useAuthStore()
    await store.load()

    await store.requestEmailChange({ currentPassword: 'password-1', email: 'new@b.test' })

    expect(update).toHaveBeenCalledWith({ currentPassword: 'password-1', email: 'new@b.test' })
    expect(store.user?.email).toBe(user.email)
  })

  test('lets a refused change reach the form', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(400, 'E_WRONG_PASSWORD'))
    const store = useAuthStore()
    await store.load()

    await expect(
      store.changePassword({ currentPassword: 'wrong', password: 'new-password-1' })
    ).rejects.toThrow('E_WRONG_PASSWORD')
  })

  test('shows the new address once the link is opened in a signed-in tab', async () => {
    const me = vi.spyOn(authApi, 'me').mockResolvedValue(user)
    vi.spyOn(accountApi, 'confirmEmailChange').mockResolvedValue()
    const store = useAuthStore()
    await store.load()
    me.mockResolvedValue({ ...user, email: 'new@b.test' })

    await store.confirmEmailChange('token-1')

    expect(store.user?.email).toBe('new@b.test')
  })

  test('opens the link without a session, reading no profile', async () => {
    const me = vi.spyOn(authApi, 'me')
    const confirm = vi.spyOn(accountApi, 'confirmEmailChange').mockResolvedValue()

    await useAuthStore().confirmEmailChange('token-1')

    expect(confirm).toHaveBeenCalledWith({ token: 'token-1' })
    expect(me).not.toHaveBeenCalled()
  })
})
