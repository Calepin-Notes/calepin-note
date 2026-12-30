import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { listModels, testKey } from '@/api/assistant_models'
import type { ProviderAccess } from '@/api/assistant_provider'
import { AssistantError } from '@/helpers/assistant_errors'
import { useAssistantStore } from '@/stores/assistant'
import { testI18n } from '@/test/i18n'
import AssistantProviderCheck from './AssistantProviderCheck.vue'

vi.mock('@/api/assistant_models', () => ({ listModels: vi.fn(), testKey: vi.fn() }))

let wrapper: VueWrapper | null = null

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useAssistantStore().update('enabled', true)
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.mocked(listModels).mockReset()
  vi.mocked(testKey).mockReset()
})

function mountCheck(hasKeyField = true): VueWrapper {
  wrapper = mount(AssistantProviderCheck, {
    props: { hasKeyField },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  return wrapper
}

function button(check: VueWrapper, name: string) {
  const found = check.findAll('button').find((item) => item.text() === name)
  if (!found) throw new Error(`No button named ${name}`)
  return found
}

async function press(check: VueWrapper, name: string): Promise<void> {
  await button(check, name).trigger('click')
  await flushPromises()
}

const answer = (check: VueWrapper) => check.get('[data-testid="assistant-check-answer"]').text()

test('asks nothing by itself, and nothing at all without the key', () => {
  const check = mountCheck()

  expect(button(check, 'Show the models').attributes('disabled')).toBeDefined()
  expect(button(check, 'Test the key').attributes('disabled')).toBeDefined()
  expect(listModels).not.toHaveBeenCalled()
})

test('lists the models of the provider and takes the one picked', async () => {
  vi.mocked(listModels).mockResolvedValue(['model-a', 'model-b'])
  const store = useAssistantStore()
  store.setKey('anthropic', 'sk-ant')
  const check = mountCheck()

  await press(check, 'Show the models')
  expect(answer(check)).toBe('2 models available.')
  await check.get('button[aria-haspopup="listbox"]').trigger('click')
  await check.findAll('[role="option"]')[1]?.trigger('mousedown')

  expect(store.settings.models.anthropic).toBe('model-b')
})

test('an empty list says to type the model', async () => {
  vi.mocked(listModels).mockResolvedValue([])
  useAssistantStore().setKey('anthropic', 'sk-ant')
  const check = mountCheck()

  await press(check, 'Show the models')

  expect(answer(check)).toBe('The provider lists no model: type its identifier.')
  expect(check.find('button[aria-haspopup="listbox"]').exists()).toBe(false)
})

test('says that the key works, then forgets it once the key changes', async () => {
  vi.mocked(testKey).mockResolvedValue()
  const store = useAssistantStore()
  store.setKey('anthropic', 'sk-ant')
  const check = mountCheck()

  await press(check, 'Test the key')
  expect(answer(check)).toBe('The key works.')
  store.setKey('anthropic', 'sk-other')
  await flushPromises()

  expect(answer(check)).toBe('')
})

test('a refused key is told', async () => {
  vi.mocked(testKey).mockRejectedValue(new AssistantError('unauthorized'))
  useAssistantStore().setKey('anthropic', 'sk-ant')
  const check = mountCheck()

  await press(check, 'Test the key')

  expect(answer(check)).toBe('The AI provider refused the key. Check it in the settings.')
})

test('a service of its own is only said to have answered', async () => {
  vi.mocked(testKey).mockResolvedValue()
  const store = useAssistantStore()
  store.update('provider', 'custom')
  store.update('customBaseUrl', 'https://llm.example.test/v1')
  store.setKey('custom', 'sk')
  const check = mountCheck()

  await press(check, 'Test the key')

  expect(answer(check)).toBe('The service answered. Some services answer without checking the key.')
})

test('offers no key test to a local model', () => {
  useAssistantStore().update('provider', 'ollama')
  const check = mountCheck(false)

  expect(check.findAll('button').map((item) => item.text())).toEqual(['Show the models'])
  expect(button(check, 'Show the models').attributes('disabled')).toBeUndefined()
})

test('asks nothing at an address changed on another device and not confirmed here', () => {
  const store = useAssistantStore()
  store.update('provider', 'custom')
  store.update('customBaseUrl', 'https://llm.example.test/v1')
  store.setKey('custom', 'sk')
  vi.spyOn(store, 'unconfirmedAddress', 'get').mockReturnValue('https://llm.example.test/v1')
  const check = mountCheck()

  expect(button(check, 'Show the models').attributes('disabled')).toBeDefined()
  expect(button(check, 'Test the key').attributes('disabled')).toBeDefined()
})

test('changing the provider aborts the call and drops its late answer', async () => {
  let access: ProviderAccess | undefined
  let resolve: (ids: string[]) => void = () => undefined
  vi.mocked(listModels).mockImplementation((given) => {
    access = given
    return new Promise((done) => (resolve = done))
  })
  const store = useAssistantStore()
  store.setKey('anthropic', 'sk-ant')
  const check = mountCheck()
  await press(check, 'Show the models')

  store.update('provider', 'ollama')
  await flushPromises()
  resolve(['late'])
  await flushPromises()

  expect(access?.signal.aborted).toBe(true)
  expect(answer(check)).toBe('')
  expect(check.find('button[aria-haspopup="listbox"]').exists()).toBe(false)
})

test('a provider that stays silent is out of reach', async () => {
  vi.useFakeTimers()
  vi.mocked(listModels).mockImplementation(
    ({ signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))))
  )
  useAssistantStore().setKey('anthropic', 'sk-ant')
  const check = mountCheck()

  await button(check, 'Show the models').trigger('click')
  await vi.advanceTimersByTimeAsync(20_000)

  expect(answer(check)).toContain('The AI provider cannot be reached.')
})
