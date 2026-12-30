import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { TEST_USER_ID } from '@/db/test_database'
import { emptyAssistantKeys } from '@/helpers/assistant_settings'
import { startTestLibrary } from '@/test/library'
import { useAssistantStore } from './assistant'
import { useLibraryStore } from './library'

/** The desktop app's declaration of the provider's base address (issue #205), replaced. */
const provider = vi.hoisted(() => ({ declareAssistantProvider: vi.fn() }))
vi.mock('@/helpers/desktop_provider', () => provider)

beforeEach(async () => {
  localStorage.clear()
  await startTestLibrary()
})
afterEach(() => {
  useLibraryStore().stop()
  vi.unstubAllEnvs()
  provider.declareAssistantProvider.mockReset()
})

const stored = (name: string) => localStorage.getItem(`${name}.${TEST_USER_ID}`)

test('starts switched off and unavailable', () => {
  const assistant = useAssistantStore()

  expect(assistant.settings.enabled).toBe(false)
  expect(assistant.available).toBe(false)
})

test('becomes available once switched on with a key, and remembers it per user', async () => {
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  assistant.setKey('anthropic', 'sk-ant-test')
  await nextTick()

  expect(assistant.available).toBe(true)
  expect(JSON.parse(stored('assistant.settings') ?? '{}')).toMatchObject({
    enabled: true,
    provider: 'anthropic',
  })
  expect(JSON.parse(stored('assistant.keys') ?? '{}')).toEqual({
    ...emptyAssistantKeys,
    anthropic: 'sk-ant-test',
  })
})

test('keeps one key per provider', () => {
  const assistant = useAssistantStore()

  assistant.setKey('anthropic', 'a')
  assistant.setKey('openai', 'b')

  expect(assistant.keys).toEqual({ ...emptyAssistantKeys, anthropic: 'a', openai: 'b' })
})

test('keeps one model per provider', () => {
  const assistant = useAssistantStore()

  assistant.setModel('mistral', 'mistral-small')

  expect(assistant.settings.models.mistral).toBe('mistral-small')
  expect(assistant.settings.models.anthropic).toBe('claude-opus-5-5')
})

test('the master switch turns the assistant off whatever is configured', () => {
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.setKey('anthropic', 'sk-ant-test')

  assistant.update('enabled', false)

  expect(assistant.available).toBe(false)
})

test('forgets the keys, in memory and in storage', async () => {
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.setKey('anthropic', 'sk-ant-test')
  await nextTick()

  assistant.forgetKeys()

  expect(stored('assistant.keys')).toBeNull()
  expect(assistant.keys).toEqual(emptyAssistantKeys)
  expect(assistant.available).toBe(false)
  await nextTick()
  expect(stored('assistant.keys')).not.toContain('sk-ant-test')
})

test('declares no provider to the native side while switched off, in the desktop app', () => {
  vi.stubEnv('MODE', 'desktop')

  useAssistantStore()

  expect(provider.declareAssistantProvider).toHaveBeenCalledExactlyOnceWith('')
})

test('declares the provider base to the native side when the settings change, in the desktop app', async () => {
  vi.stubEnv('MODE', 'desktop')
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  await nextTick()
  assistant.update('provider', 'custom')
  assistant.update('customBaseUrl', 'http://localhost:11434/v1')
  await nextTick()

  expect(provider.declareAssistantProvider.mock.calls).toEqual([
    [''],
    ['https://api.anthropic.com'],
    ['http://localhost:11434/v1'],
  ])
})

test('declares nothing on the web', async () => {
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  await nextTick()

  expect(provider.declareAssistantProvider).not.toHaveBeenCalled()
})
