import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { disposePinia, getActivePinia } from 'pinia'
import type { AssistantAccountSettings, AuthUser } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { readPendingAccountUpdate } from '@/helpers/account_update'
import { accountUser, signInAccount } from '@/test/account'
import { startTestLibrary } from '@/test/library'
import { useAssistantStore } from './assistant'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'

/** The provider and the models follow the account; the switch and the keys do not (SPEC §9, issue #134). */

const profile = (assistantSettings: AuthUser['assistantSettings'] = null): AuthUser => ({
  ...accountUser,
  id: TEST_USER_ID,
  assistantSettings,
})
const mistral: AssistantAccountSettings = { provider: 'mistral', models: { mistral: 'small' } }
const storageKey = `assistant.settings.${TEST_USER_ID}`

/** The server records what it is sent and answers the profile with it. */
function recordingServer() {
  return vi
    .spyOn(accountApi, 'update')
    .mockImplementation(async (input) => profile(input.assistantSettings ?? null))
}

beforeEach(async () => {
  vi.restoreAllMocks()
  localStorage.clear()
  await startTestLibrary()
})
afterEach(() => {
  vi.useRealTimers()
  useLibraryStore().stop()
  // Its auth store listens to the window: it must not answer in the next test.
  const pinia = getActivePinia()
  if (pinia) disposePinia(pinia)
})

test('shows the provider and the models of the account, the switch staying off here', async () => {
  await signInAccount(profile(mistral))

  const { settings } = useAssistantStore()

  expect(settings).toMatchObject({ enabled: false, provider: 'mistral' })
  expect(settings.models.mistral).toBe('small')
})

test('records a change on the account once typing stops', async () => {
  vi.useFakeTimers()
  const update = recordingServer()
  await signInAccount(profile())
  const assistant = useAssistantStore()

  assistant.update('provider', 'mistral')
  assistant.setModel('mistral', 'sma')
  assistant.setModel('mistral', 'small')
  expect(update).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)

  expect(update).toHaveBeenCalledExactlyOnceWith({ assistantSettings: mistral })
  expect(assistant.settings.models.mistral).toBe('small')
})

test('never sends a key, the switch nor the custom address to our server', async () => {
  vi.useFakeTimers()
  const update = recordingServer()
  await signInAccount(profile())
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  assistant.setKey('mistral', 'sk-secret')
  assistant.setKey('custom', 'sk-secret')
  assistant.update('customBaseUrl', 'https://llm.example.test/v1')
  await vi.advanceTimersByTimeAsync(1000)
  expect(update).not.toHaveBeenCalled()

  assistant.update('provider', 'mistral')
  await vi.advanceTimersByTimeAsync(1000)
  expect(update.mock.calls).toEqual([[{ assistantSettings: { provider: 'mistral', models: {} } }]])
  expect(JSON.stringify(readPendingAccountUpdate(localStorage, TEST_USER_ID))).not.toContain('sk-secret')
})

test('offline, a change is shown and waits to be recorded', async () => {
  vi.useFakeTimers()
  await signInAccount(profile())
  const update = vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const assistant = useAssistantStore()

  assistant.update('provider', 'groq')
  await vi.advanceTimersByTimeAsync(1000)
  expect(assistant.settings.provider).toBe('groq')

  update.mockRestore()
  const online = recordingServer()
  window.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(0)

  expect(online).toHaveBeenCalledExactlyOnceWith({ assistantSettings: { provider: 'groq', models: {} } })
})

test('takes a change made on another device, keeping the keys of this one', async () => {
  await signInAccount(profile())
  const assistant = useAssistantStore()
  assistant.setKey('mistral', 'sk-here')
  vi.spyOn(authApi, 'me').mockResolvedValue(profile(mistral))

  await useAuthStore().refreshAccount()

  expect(assistant.settings.provider).toBe('mistral')
  expect(assistant.keys.mistral).toBe('sk-here')
})

test('gives the account the settings of this device from before, once', async () => {
  localStorage.setItem(storageKey, JSON.stringify({ enabled: true, ...mistral }))
  const update = recordingServer()
  await signInAccount(profile())
  const assistant = useAssistantStore()

  await assistant.offerToAccount()
  await nextTick()
  await assistant.offerToAccount()

  expect(update).toHaveBeenCalledExactlyOnceWith({ assistantSettings: mistral })
})

test('leaves the settings another device already gave the account', async () => {
  localStorage.setItem(storageKey, JSON.stringify({ enabled: true, ...mistral }))
  const update = recordingServer()
  await signInAccount(profile())
  vi.spyOn(authApi, 'me').mockResolvedValue(profile({ provider: 'groq', models: {} }))

  await useAssistantStore().offerToAccount()

  expect(update).not.toHaveBeenCalled()
})

test('offers nothing when nothing was chosen here, nor to an older server', async () => {
  const update = recordingServer()
  await signInAccount(profile())
  const me = vi.spyOn(authApi, 'me')
  me.mockClear()
  await useAssistantStore().offerToAccount()
  expect(me).not.toHaveBeenCalled()

  useAssistantStore().update('provider', 'groq')
  const older = { ...profile() }
  delete older.assistantSettings
  me.mockResolvedValue(older)
  useAuthStore().$patch({ user: older })
  await useAssistantStore().offerToAccount()

  expect(update).not.toHaveBeenCalled()
})
