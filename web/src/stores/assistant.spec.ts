import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { TEST_USER_ID } from '@/db/test_database'
import { promptLimits } from '@/helpers/assistant_prompts'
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

test('adds a prompt of the user, trimmed, and stores it', async () => {
  const assistant = useAssistantStore()

  assistant.savePrompt({ name: '  Translate ', instruction: ' Translate into English. ' })
  await nextTick()

  expect(assistant.prompts).toHaveLength(1)
  expect(assistant.prompts[0]).toMatchObject({ name: 'Translate', instruction: 'Translate into English.' })
  expect(assistant.prompts[0]?.id).not.toBe('')
  expect(stored('assistant.prompts')).toContain('Translate into English.')
})

test('ignores a prompt without a name or an instruction', () => {
  const assistant = useAssistantStore()

  assistant.savePrompt({ name: ' ', instruction: 'x' })
  assistant.savePrompt({ name: 'x', instruction: '' })

  expect(assistant.prompts).toEqual([])
})

test('replaces a prompt saved again with its id, and removes one', () => {
  const assistant = useAssistantStore()
  assistant.savePrompt({ name: 'One', instruction: 'First' })
  assistant.savePrompt({ name: 'Two', instruction: 'Second' })
  const [one, two] = assistant.prompts

  assistant.savePrompt({ id: one?.id, name: 'One bis', instruction: 'Changed' })
  assistant.removePrompt(two?.id ?? '')

  expect(assistant.prompts).toEqual([{ id: one?.id, name: 'One bis', instruction: 'Changed' }])
})

test('stops adding prompts at the limit', () => {
  const assistant = useAssistantStore()
  for (let index = 0; index < promptLimits.count + 2; index += 1) {
    assistant.savePrompt({ name: `Prompt ${index}`, instruction: 'x' })
  }

  expect(assistant.prompts).toHaveLength(promptLimits.count)
  expect(assistant.canAddPrompt).toBe(false)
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
