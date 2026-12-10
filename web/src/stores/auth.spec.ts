import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { i18n } from '@/i18n'
import { useAuthStore } from './auth'
import { deviceTimeZone } from '@/helpers/time_zone'
import { nextTick } from 'vue'
import { resetTheme, useTheme } from '@/composables/useTheme'
import { themeFamilyStorageKey } from '@/helpers/theme'
import { readPendingAccountUpdate, writePendingAccountUpdate } from '@/helpers/account_update'
import { readCachedUser } from '@/helpers/cached_user'

const user: AuthUser = {
  id: '0190',
  email: 'a@b.test',
  emailVerified: false,
  locale: 'fr',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: null,
  themeStepSeen: true,
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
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
  setActivePinia(createPinia())
  const store = useAuthStore()

  await store.load()

  expect(store.user).toEqual(user)
})

test('a 401 clears the cached profile', async () => {
  vi.spyOn(authApi, 'me')
    .mockResolvedValueOnce(user)
    .mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  await useAuthStore().load()
  setActivePinia(createPinia())
  await useAuthStore().load()
  setActivePinia(createPinia())

  await expect(useAuthStore().load()).resolves.toBeUndefined()

  expect(useAuthStore().user).toBeNull()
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

test('logs out locally when offline and closes the session at the next start', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue(user)
  const logout = vi.spyOn(authApi, 'logout').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const me = vi.spyOn(authApi, 'me').mockResolvedValue(user)
  await useAuthStore().login({ email: user.email, password: 'x' })

  await useAuthStore().logout()
  expect(useAuthStore().user).toBeNull()
  expect(localStorage.getItem('auth.user')).toBeNull()

  setActivePinia(createPinia())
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

describe('color theme of the account', () => {
  /** The server as the account API: answers the profile with the input applied. */
  function fakeAccount(profile: AuthUser = user) {
    let current = profile
    return vi.spyOn(accountApi, 'update').mockImplementation((input) => {
      current = {
        ...current,
        theme: input.theme ?? current.theme,
        themeStepSeen: current.themeStepSeen || input.themeStepSeen === true,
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

  test('leaves Calepin and records nothing when neither the account nor the device chose', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()

    await useAuthStore().load()
    await settle()

    expect(useTheme().family.value).toBe('calepin')
    expect(update).not.toHaveBeenCalled()
  })

  test("gives the device's theme to an account that never chose one", async () => {
    localStorage.setItem(themeFamilyStorageKey, JSON.stringify('graphite'))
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
    expect(localStorage.getItem('account.pendingUpdate')).toBeNull()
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
    setActivePinia(createPinia())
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

  test('drops what the server refuses for good', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(422, 'E_VALIDATION_ERROR'))
    const store = useAuthStore()
    await store.load()

    useTheme().setFamily('nord')
    await settle()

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
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    const update = fakeAccount()
    const store = useAuthStore()

    await store.load()
    await settle()

    expect(store.user?.theme).toBeNull()
    expect(update).not.toHaveBeenCalled()
  })

  test('marks the theme step as seen at once and records it', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ ...user, themeStepSeen: false })
    const update = fakeAccount({ ...user, themeStepSeen: false })
    const store = useAuthStore()
    await store.load()

    store.markThemeStepSeen()

    expect(store.user?.themeStepSeen).toBe(true)
    await settle()
    expect(update).toHaveBeenCalledWith({ themeStepSeen: true })
    expect(store.user?.themeStepSeen).toBe(true)
  })

  test('does nothing when marking the step as seen while signed out', () => {
    const update = fakeAccount()

    useAuthStore().markThemeStepSeen()

    expect(update).not.toHaveBeenCalled()
  })
})
