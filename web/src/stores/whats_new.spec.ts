import { beforeEach, afterEach, describe, expect, test, vi, type MockInstance } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { startTestLibrary } from '@/test/library'
import { newAccount } from '@/test/onboarding'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useOnboardingStore } from './onboarding'
import { useTourStore } from './tour'
import { useWhatsNewStore } from './whats_new'

const build = vi.hoisted(() => ({ appVersion: '0.5.1' as string | null }))
vi.mock('@/helpers/app_version', () => build)
vi.mock('@/whats_new/releases', () => ({
  whatsNewReleases: ['0.6.0', '0.5.0', '0.4.0'].map((version) => ({
    version,
    date: '2026-12-28',
    items: { en: ['One', 'Two'], fr: ['Un', 'Deux'] },
  })),
}))

let update: MockInstance<typeof accountApi.update>

/** Signs in an account past the assistant, unless told otherwise. */
async function signInAs(overrides: Partial<AuthUser> = {}) {
  const account = newAccount({ onboardingCompleted: true, ...overrides })
  vi.spyOn(authApi, 'me').mockResolvedValue(account)
  update = vi
    .spyOn(accountApi, 'update')
    .mockImplementation((input) =>
      Promise.resolve({ ...account, lastSeenVersion: input.lastSeenVersion ?? account.lastSeenVersion })
    )
  await useAuthStore().load()
  return useWhatsNewStore()
}

beforeEach(async () => {
  build.appVersion = '0.5.1'
  await startTestLibrary()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

describe('the notice after an update', () => {
  test('announces the newest release of this version to an account that saw an older one', async () => {
    const store = await signInAs({ lastSeenVersion: '0.4.0' })

    expect(store.announced?.version).toBe('0.5.0')
  })

  test('announces it to an account older than the record', async () => {
    const store = await signInAs({ lastSeenVersion: null })
    store.start()

    expect(store.announced?.version).toBe('0.5.0')
    expect(update).not.toHaveBeenCalled()
  })

  test('closing it records the running version, and announces nothing more', async () => {
    const store = await signInAs({ lastSeenVersion: '0.4.0' })

    store.markSeen()

    expect(update).toHaveBeenCalledExactlyOnceWith({ lastSeenVersion: '0.5.1' })
    expect(store.announced).toBeNull()
    expect(store.open).toBe(false)
  })

  test('is gone once another device recorded a newer version', async () => {
    const store = await signInAs({ lastSeenVersion: '0.6.0' })

    expect(store.announced).toBeNull()
    store.markSeen()
    expect(update).not.toHaveBeenCalled()
  })

  test('waits behind the assistant and the tour', async () => {
    const store = await signInAs({ lastSeenVersion: '0.4.0' })

    useOnboardingStore().open = true
    expect(store.announced).toBeNull()
    useOnboardingStore().open = false
    useTourStore().start('wide')
    expect(store.announced).toBeNull()
    useTourStore().stop()
    expect(store.announced?.version).toBe('0.5.0')
  })

  test('never shows in a build without a version, which records nothing', async () => {
    build.appVersion = null
    const store = await signInAs({ onboardingCompleted: false })

    store.start()
    store.show()

    expect(store.announced).toBeNull()
    expect(update).not.toHaveBeenCalled()
  })

  test('shows nothing without an account', () => {
    expect(useWhatsNewStore().announced).toBeNull()
  })
})

test('a new account starts from the running version, without any news', async () => {
  const store = await signInAs({ onboardingCompleted: false })
  expect(store.announced).toBeNull()

  store.start()

  expect(update).toHaveBeenCalledExactlyOnceWith({ lastSeenVersion: '0.5.1' })
  useAuthStore().completeOnboarding()
  expect(store.announced).toBeNull()
})

test('opening the news shows the releases up to this version and counts as seen', async () => {
  const store = await signInAs({ lastSeenVersion: '0.4.0' })

  store.show()

  expect(store.open).toBe(true)
  expect(store.releases.map(({ version }) => version)).toEqual(['0.5.0', '0.4.0'])
  expect(useAuthStore().user?.lastSeenVersion).toBe('0.5.1')
})

test('opening them again from the help records nothing more', async () => {
  const store = await signInAs({ lastSeenVersion: '0.5.1' })

  store.show()

  expect(store.open).toBe(true)
  expect(update).not.toHaveBeenCalled()
})
