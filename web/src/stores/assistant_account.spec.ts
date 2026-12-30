import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { disposePinia, getActivePinia } from 'pinia'
import { mergeAssistantSettings, type AssistantAccountSettings, type AuthUser } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { readPendingAccountUpdate } from '@/helpers/account_update'
import { accountUser, signInAccount } from '@/test/account'
import { startTestLibrary } from '@/test/library'
import { AssistantError } from '@/helpers/assistant_errors'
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
const custom = (customBaseUrl: string): AssistantAccountSettings => ({
  provider: 'custom',
  models: { custom: 'local-model' },
  customBaseUrl,
})
const storageKey = `assistant.settings.${TEST_USER_ID}`

/** The server records what it is sent and answers the profile with it. */
function recordingServer() {
  return vi
    .spyOn(accountApi, 'update')
    .mockImplementation(async (input) => profile(mergeAssistantSettings(null, input.assistantSettings ?? {})))
}

/** The desktop app's declaration of the provider's base address (issue #205), replaced. */
const provider = vi.hoisted(() => ({ declareAssistantProvider: vi.fn() }))
vi.mock('@/helpers/desktop_provider', () => provider)

beforeEach(async () => {
  vi.restoreAllMocks()
  localStorage.clear()
  await startTestLibrary()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  provider.declareAssistantProvider.mockReset()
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

test('never sends a key nor the switch to our server', async () => {
  vi.useFakeTimers()
  const update = recordingServer()
  await signInAccount(profile())
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  assistant.setKey('mistral', 'sk-secret')
  assistant.setKey('custom', 'sk-secret')
  assistant.update('customBaseUrl', 'https://user:sk-secret@llm.example.test/v1')
  await vi.advanceTimersByTimeAsync(1000)
  expect(update).not.toHaveBeenCalled()

  assistant.update('provider', 'mistral')
  await vi.advanceTimersByTimeAsync(1000)
  expect(update.mock.calls).toEqual([[{ assistantSettings: { provider: 'mistral' } }]])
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

  expect(online).toHaveBeenCalledExactlyOnceWith({ assistantSettings: { provider: 'groq' } })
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
  vi.spyOn(authApi, 'me').mockResolvedValue(profile({ provider: 'groq', models: { mistral: 'large' } }))

  await useAssistantStore().offerToAccount()

  expect(update).not.toHaveBeenCalled()
})

test('adds to the account the models only this device has', async () => {
  localStorage.setItem(storageKey, JSON.stringify({ enabled: true, ...mistral }))
  const update = recordingServer()
  await signInAccount(profile())
  vi.spyOn(authApi, 'me').mockResolvedValue(profile({ provider: 'groq' }))

  await useAssistantStore().offerToAccount()
  await vi.waitFor(() => expect(update).toHaveBeenCalled(), 2000)

  expect(update).toHaveBeenCalledExactlyOnceWith({ assistantSettings: { models: { mistral: 'small' } } })
})

test('never offers the settings of one account to the next one signed in', async () => {
  localStorage.setItem(storageKey, JSON.stringify({ enabled: true, ...mistral }))
  await signInAccount(profile())
  const auth = useAuthStore()
  const other = { ...profile(), id: 'another-account' }
  vi.spyOn(authApi, 'me').mockImplementation(async () => {
    auth.$patch({ user: other })
    return other
  })

  await useAssistantStore().offerToAccount()

  expect(readPendingAccountUpdate(localStorage, other.id)).toEqual({})
  expect(auth.user?.assistantSettings).toBeNull()
})

test('a change made offline leaves what another device changed meanwhile', async () => {
  vi.useFakeTimers()
  await signInAccount(profile(custom('https://mine.example.test/v1')))
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const assistant = useAssistantStore()
  assistant.setModel('custom', 'other-model')
  await vi.advanceTimersByTimeAsync(1000)
  vi.spyOn(authApi, 'me').mockResolvedValue(profile({ provider: 'groq', models: { groq: 'llama' } }))

  await useAuthStore().refreshAccount()

  expect(readPendingAccountUpdate(localStorage, TEST_USER_ID)).toEqual({
    assistantSettings: { models: { custom: 'other-model' } },
  })
  expect(assistant.settings).toMatchObject({
    provider: 'groq',
    models: { groq: 'llama', custom: 'other-model' },
  })
})

test('an address typed in another tab of this device needs no confirmation', async () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify({ enabled: true, ...custom('https://mine.example.test/v1') })
  )
  await signInAccount(profile(custom('https://new.example.test/v1')))
  const assistant = useAssistantStore()
  expect(assistant.unconfirmedAddress).not.toBeNull()

  localStorage.setItem(
    storageKey,
    JSON.stringify({ enabled: true, ...custom('https://new.example.test/v1') })
  )
  window.dispatchEvent(new StorageEvent('storage', { key: storageKey }))

  expect(assistant.unconfirmedAddress).toBeNull()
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

/** A device set up with its own address, then the address changed on another device. */
async function changedElsewhere() {
  localStorage.setItem(
    storageKey,
    JSON.stringify({ enabled: true, ...custom('https://mine.example.test/v1') })
  )
  await signInAccount(profile(custom('https://mine.example.test/v1')))
  const assistant = useAssistantStore()
  assistant.setKey('custom', 'sk-here')
  expect(assistant.available).toBe(true)
  vi.spyOn(authApi, 'me').mockResolvedValue(profile(custom('https://new.example.test/v1')))
  await useAuthStore().refreshAccount()
  return assistant
}

test('an address typed here is recorded on the account, and needs no confirmation', async () => {
  vi.useFakeTimers()
  const update = recordingServer()
  await signInAccount(profile())
  const assistant = useAssistantStore()
  assistant.update('enabled', true)

  assistant.update('provider', 'custom')
  assistant.setModel('custom', 'local-model')
  assistant.update('customBaseUrl', 'https://mine.example.test/v1')
  await vi.advanceTimersByTimeAsync(1000)

  expect(update).toHaveBeenCalledExactlyOnceWith({
    assistantSettings: custom('https://mine.example.test/v1'),
  })
  expect(assistant.unconfirmedAddress).toBeNull()
  expect(assistant.available).toBe(true)
})

test('an address changed on another device allows no call before it is confirmed', async () => {
  const assistant = await changedElsewhere()

  expect(assistant.unconfirmedAddress).toBe('https://new.example.test/v1')
  expect(assistant.available).toBe(false)
  expect(() => assistant.settingsForCall()).toThrow(AssistantError)

  assistant.confirmAddress()

  expect(assistant.unconfirmedAddress).toBeNull()
  expect(assistant.available).toBe(true)
  expect(assistant.settingsForCall().customBaseUrl).toBe('https://new.example.test/v1')
  expect(assistant.keys.custom).toBe('sk-here')
})

test('changing another setting does not confirm the address', async () => {
  const assistant = await changedElsewhere()
  recordingServer()

  assistant.update('enabled', false)
  assistant.update('enabled', true)
  assistant.setModel('custom', 'other-model')
  await nextTick()

  expect(assistant.unconfirmedAddress).toBe('https://new.example.test/v1')
  expect(useAuthStore().user?.assistantSettings?.customBaseUrl).toBe('https://new.example.test/v1')
  expect(JSON.parse(localStorage.getItem(storageKey) ?? '{}')).toMatchObject({
    customBaseUrl: 'https://mine.example.test/v1',
  })
})

test('the desktop app declares the new address to its native side only once confirmed', async () => {
  vi.stubEnv('MODE', 'desktop')
  const assistant = await changedElsewhere()
  await nextTick()
  expect(provider.declareAssistantProvider).toHaveBeenLastCalledWith('')
  const declared = () => provider.declareAssistantProvider.mock.calls.flat()
  expect(declared()).not.toContain('https://new.example.test/v1')

  assistant.confirmAddress()
  await nextTick()

  expect(provider.declareAssistantProvider).toHaveBeenLastCalledWith('https://new.example.test/v1')
})
