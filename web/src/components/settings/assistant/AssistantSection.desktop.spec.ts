import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { startTestLibrary } from '@/test/library'
import { testI18n } from '@/test/i18n'
import type { Keychain } from '@/helpers/desktop_keychain'

/** The desktop app with a keychain, empty. */
const keychain: Keychain = {
  load: () => Promise.resolve(null),
  save: () => Promise.resolve(),
  clear: () => Promise.resolve(),
}

vi.mock('@/helpers/desktop_keychain', async (original) => ({
  ...(await original<typeof import('@/helpers/desktop_keychain')>()),
  desktopKeychain: () => keychain,
}))

const { useAssistantStore } = await import('@/stores/assistant')
const { useLibraryStore } = await import('@/stores/library')
const { default: AssistantSection } = await import('./AssistantSection.vue')

beforeEach(async () => {
  localStorage.clear()
  await startTestLibrary()
})
afterEach(() => {
  useLibraryStore().stop()
  vi.unstubAllEnvs()
})

test('says the key is kept in the system keychain, not in the browser', async () => {
  useAssistantStore().update('enabled', true)
  const wrapper = mount(AssistantSection, { global: { plugins: [testI18n()] } })
  await flushPromises()

  expect(wrapper.text()).toContain("kept in your system's keychain, on this device only")
  expect(wrapper.text()).not.toContain("browser's storage")
})

test('asks no CORS of a local model or of an address of its own: the desktop app calls them natively', async () => {
  vi.stubEnv('MODE', 'desktop')
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.update('provider', 'ollama')
  const wrapper = mount(AssistantSection, { global: { plugins: [testI18n()] } })
  await flushPromises()

  expect(wrapper.get('[data-testid="assistant-local-hint"]').text()).toBe(
    'The model runs on this device: nothing goes out to the Internet.'
  )
  assistant.update('provider', 'custom')
  await flushPromises()
  expect(wrapper.find('[data-testid="assistant-cors-hint"]').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('CORS')
})
