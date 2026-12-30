import { afterEach, beforeEach, expect, test, vi } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { startTestLibrary } from '@/test/library'
import Dexie from 'dexie'
import type { AuthUser } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { authApi } from '@/api/auth'
import { accountDeletionApi } from '@/api/account_deletion'
import { ApiError } from '@/api/errors'
import { localDatabaseName } from '@/helpers/local_database'
import { readCachedUser } from '@/helpers/cached_user'
import { deviceTimeZone } from '@/helpers/time_zone'
import { useAuthStore } from './auth'
import { useAccountDeletionStore } from './account_deletion'
import { useAssistantStore } from './assistant'
import { useLibraryStore } from './library'

const user: AuthUser = {
  id: TEST_USER_ID,
  email: 'a@b.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  twoFactorEnabled: false,
  mcpEnabled: true,
  onboardingCompleted: true,
  lastSeenVersion: null,
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

const purgeAt = '2027-01-11T10:00:00.000Z'

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
  vi.spyOn(authApi, 'me').mockResolvedValue(user)
  vi.spyOn(authApi, 'logout').mockResolvedValue(null)
  await useAuthStore().load()
})

afterEach(async () => {
  await useLibraryStore().stop()
})

test('deletes the account with the credentials and answers the purge date', async () => {
  const remove = vi.spyOn(accountDeletionApi, 'delete').mockResolvedValue({ purgeAt })

  const answer = await useAccountDeletionStore().deleteAccount({ password: 'pw', code: '123456' })

  expect(remove).toHaveBeenCalledExactlyOnceWith({ password: 'pw', code: '123456' })
  expect(answer).toBe(purgeAt)
})

test('wipes the device once the account is deleted', async () => {
  vi.spyOn(accountDeletionApi, 'delete').mockResolvedValue({ purgeAt })
  const assistant = useAssistantStore()
  assistant.setKey('anthropic', 'sk-test')

  await useAccountDeletionStore().deleteAccount({ password: 'pw' })

  expect(await Dexie.exists(localDatabaseName(TEST_USER_ID))).toBe(false)
  expect(useLibraryStore().ready).toBe(false)
  expect(useAuthStore().user).toBeNull()
  expect(readCachedUser(localStorage)).toBeNull()
  expect(assistant.keys.anthropic).toBe('')
})

test('a refusal keeps the account, the session and the local data', async () => {
  vi.spyOn(accountDeletionApi, 'delete').mockRejectedValue(new ApiError(400, 'E_INVALID_CREDENTIALS'))

  await expect(useAccountDeletionStore().deleteAccount({ password: 'wrong' })).rejects.toMatchObject({
    code: 'E_INVALID_CREDENTIALS',
  })

  expect(useAuthStore().user?.id).toBe(TEST_USER_ID)
  expect(useLibraryStore().ready).toBe(true)
  expect(await Dexie.exists(localDatabaseName(TEST_USER_ID))).toBe(true)
})
