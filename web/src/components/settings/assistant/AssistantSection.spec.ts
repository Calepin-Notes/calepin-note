import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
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

test('an OpenAI-compatible provider has its own address, model and optional key', async () => {
  const wrapper = mountSection()
  const assistant = useAssistantStore()
  await wrapper.get('input[type="checkbox"]').setValue(true)
  await field(wrapper, 'API key').setValue('sk-ant-test')

  await wrapper.get('input[type="radio"][value="openai"]').setValue(true)

  expect(assistant.settings.provider).toBe('openai')
  expect((field(wrapper, 'API address').element as HTMLInputElement).value).toBe('https://api.openai.com/v1')
  expect((field(wrapper, 'API key').element as HTMLInputElement).value).toBe('')
  expect(wrapper.text()).toContain('Leave empty for a local model without a key.')
  expect(status(wrapper).attributes('data-status')).toBe('incomplete')
  await field(wrapper, 'Model').setValue('local-model')

  expect(assistant.settings.openaiModel).toBe('local-model')
  expect(assistant.settings.anthropicModel).toBe('claude-opus-5-5')
  expect(status(wrapper).attributes('data-status')).toBe('ready')
})

test('refuses an address without HTTPS on another machine', async () => {
  const wrapper = mountSection()
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.update('provider', 'openai')
  assistant.update('openaiModel', 'local-model')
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
