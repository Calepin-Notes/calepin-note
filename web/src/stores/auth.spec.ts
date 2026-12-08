import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { i18n } from '@/i18n'
import { useAuthStore } from './auth'

const user: AuthUser = {
  id: '0190',
  email: 'a@b.test',
  emailVerified: false,
  locale: 'fr',
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

beforeEach(() => {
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

test('rethrows other errors', async () => {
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
