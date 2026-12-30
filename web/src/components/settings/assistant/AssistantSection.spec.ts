import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { accountUser } from '@/test/account'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useAssistantStore } from '@/stores/assistant'
import { testI18n } from '@/test/i18n'
import AssistantSection from './AssistantSection.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

const mountSection = () => mount(AssistantSection, { global: { plugins: [testI18n()] } })

const status = (wrapper: VueWrapper) => wrapper.get('[data-testid="assistant-status"]')

function field(wrapper: VueWrapper, label: string) {
  const found = wrapper.findAll('label').find((item) => item.text() === label)
  if (!found) throw new Error(`No field labelled ${label}`)
  return wrapper.get(`[id="${found.attributes('for')}"]`)
}

test('is off by default: only the switch shows, and nothing about a key', () => {
  const wrapper = mountSection()

  expect(wrapper.get('input[type="checkbox"]').element).toHaveProperty('checked', false)
  expect(status(wrapper).text()).toBe('The assistant is off.')
  expect(wrapper.find('input[type="password"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="assistant-prompts"]').exists()).toBe(false)
})

test('switched on, warns clearly about where the key is kept and what is sent', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(useAssistantStore().settings.enabled).toBe(true)
  expect(wrapper.text()).toContain("kept in this browser's storage, on this device only")
  expect(wrapper.text()).toContain('never receives it')
  expect(wrapper.text()).toContain('sends the selected passage, the title and the surrounding text')
  expect(status(wrapper).text()).toBe('Fill in the model and the key to use the assistant.')
})

test('a key makes the assistant ready, and is typed in a password field', async () => {
  const wrapper = mountSection()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  await field(wrapper, 'API key').setValue('sk-ant-test')

  expect(field(wrapper, 'API key').attributes('type')).toBe('password')
  // Not the account's password: the browser must not offer to fill it in.
  expect(field(wrapper, 'API key').attributes('autocomplete')).toBe('new-password')
  expect(useAssistantStore().keys.anthropic).toBe('sk-ant-test')
  expect(status(wrapper).text()).toBe('The assistant is ready.')
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})

test('Anthropic has a default model and no address field', async () => {
  const wrapper = mountSection()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect((field(wrapper, 'Model').element as HTMLInputElement).value).toBe('claude-opus-5-5')
  expect(wrapper.findAll('label').some((label) => label.text() === 'API address')).toBe(false)
})

test('offers every provider by name', async () => {
  const wrapper = mountSection()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  const options = field(wrapper, 'Provider')
    .findAll('option')
    .map((option) => option.text())

  expect(options).toEqual([
    'Anthropic (Claude)',
    'OpenAI',
    'Mistral',
    'Google Gemini',
    'OpenRouter',
    'Groq',
    'DeepSeek',
    'xAI (Grok)',
    'Ollama',
    'LM Studio',
    'Other (OpenAI-compatible)',
  ])
})

test('a named provider shows its address and keeps its own model and key', async () => {
  const wrapper = mountSection()
  const assistant = useAssistantStore()
  await wrapper.get('input[type="checkbox"]').setValue(true)
  await field(wrapper, 'API key').setValue('sk-ant-test')

  await field(wrapper, 'Provider').setValue('mistral')

  expect(assistant.settings.provider).toBe('mistral')
  expect(wrapper.get('[data-testid="assistant-endpoint"]').text()).toBe(
    'API address: https://api.mistral.ai/v1'
  )
  expect(wrapper.findAll('label').some((label) => label.text() === 'API address')).toBe(false)
  expect((field(wrapper, 'API key').element as HTMLInputElement).value).toBe('')
  await field(wrapper, 'Model').setValue('mistral-small')
  expect(status(wrapper).attributes('data-status')).toBe('incomplete')
  await field(wrapper, 'API key').setValue('sk-mistral')

  expect(assistant.settings.models.mistral).toBe('mistral-small')
  expect(assistant.settings.models.anthropic).toBe('claude-opus-5-5')
  expect(assistant.keys).toMatchObject({ anthropic: 'sk-ant-test', mistral: 'sk-mistral' })
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})

test('a local model needs no key and says what its server must allow', async () => {
  const wrapper = mountSection()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  await field(wrapper, 'Provider').setValue('ollama')
  await field(wrapper, 'Model').setValue('llama3')

  expect(wrapper.find('input[type="password"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('API address: http://localhost:11434/v1')
  expect(wrapper.text()).toContain('The local server must allow calls from this page')
  expect(wrapper.text()).toContain('or use the desktop app, which does not need it.')
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})

test('any other OpenAI-compatible service takes a typed address and an optional key', async () => {
  const wrapper = mountSection()
  const assistant = useAssistantStore()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  await field(wrapper, 'Provider').setValue('custom')
  await field(wrapper, 'Model').setValue('local-model')

  expect(wrapper.text()).toContain('Leave empty if the service does not ask for one.')
  expect(wrapper.get('[data-testid="assistant-cors-hint"]').text()).toContain(
    'The service must accept calls made from a browser (CORS). The desktop app reaches it either way.'
  )
  expect(status(wrapper).attributes('data-status')).toBe('incomplete')
  await field(wrapper, 'API address').setValue('https://llm.example.test/v1')

  expect(assistant.settings.customBaseUrl).toBe('https://llm.example.test/v1')
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})

test('refuses an address without HTTPS on another machine', async () => {
  const wrapper = mountSection()
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.update('provider', 'custom')
  assistant.setModel('custom', 'local-model')
  await wrapper.vm.$nextTick()

  await field(wrapper, 'API address').setValue('http://example.test/v1')

  expect(wrapper.text()).toContain('Without HTTPS, only an address on this device (localhost) is accepted.')
  expect(status(wrapper).attributes('data-status')).toBe('incomplete')
  await field(wrapper, 'API address').setValue('nonsense')
  expect(wrapper.text()).toContain('Enter a full address starting with https://.')
})

test('switched on, shows the prompts of the user', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(wrapper.find('[data-testid="assistant-prompts"]').exists()).toBe(true)
})

test('an address changed on another device is shown with a button to confirm it', async () => {
  const address = 'https://new.example.test/v1'
  const assistantSettings = { provider: 'custom' as const, models: { custom: 'm' }, customBaseUrl: address }
  useAuthStore().$patch({ user: { ...accountUser, assistantSettings } })
  useLibraryStore().$patch({ userId: accountUser.id })
  const wrapper = mountSection()
  await wrapper.get('input[type="checkbox"]').setValue(true)

  const notice = wrapper.get('[data-testid="assistant-confirm-address"]')
  expect(notice.text()).toContain(address)
  expect(status(wrapper).attributes('data-status')).toBe('unconfirmed')
  await notice.get('button').trigger('click')

  expect(wrapper.find('[data-testid="assistant-confirm-address"]').exists()).toBe(false)
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})
