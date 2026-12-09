import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { i18n } from '@/i18n'
import { useAuthStore } from './auth'
import { deviceTimeZone } from '@/helpers/time_zone'

const user: AuthUser = {
  id: '0190',
  email: 'a@b.test',
  emailVerified: false,
  locale: 'fr',
  timeZone: deviceTimeZone() ?? 'UTC',
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

beforeEach(() => {
  localStorage.clear()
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
