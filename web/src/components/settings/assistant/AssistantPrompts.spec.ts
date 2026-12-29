import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { promptLimits } from '@/helpers/assistant_prompts'
import { useAssistantStore } from '@/stores/assistant'
import { testI18n } from '@/test/i18n'
import AssistantPrompts from './AssistantPrompts.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

const mountPrompts = () => mount(AssistantPrompts, { global: { plugins: [testI18n()] } })

const button = (wrapper: VueWrapper, text: string) => {
  const found = wrapper.findAll('button').find((item) => item.text() === text)
  if (!found) throw new Error(`No button ${text}`)
  return found
}

const rows = (wrapper: VueWrapper) => wrapper.findAll('[data-testid="assistant-prompt-row"]')

test('says so when the user has no prompt yet', () => {
  const wrapper = mountPrompts()

  expect(wrapper.text()).toContain('No prompt of your own yet.')
  expect(rows(wrapper)).toHaveLength(0)
})

test('adds a prompt through the form', async () => {
  const wrapper = mountPrompts()

  await button(wrapper, 'New prompt').trigger('click')
  await wrapper.get('input').setValue('Translate')
  await wrapper.get('textarea').setValue('Translate into English.')
  await wrapper.get('form').trigger('submit')

  expect(useAssistantStore().prompts).toMatchObject([
    { name: 'Translate', instruction: 'Translate into English.' },
  ])
  expect(rows(wrapper)).toHaveLength(1)
  expect(rows(wrapper)[0]?.text()).toContain('Translate')
  expect(wrapper.find('form').exists()).toBe(false)
})

test('cannot save a prompt without a name or an instruction', async () => {
  const wrapper = mountPrompts()

  await button(wrapper, 'New prompt').trigger('click')
  await wrapper.get('input').setValue('Translate')

  expect(button(wrapper, 'Save').attributes('disabled')).toBeDefined()
})

test('cancelling the form adds nothing', async () => {
  const wrapper = mountPrompts()

  await button(wrapper, 'New prompt').trigger('click')
  await wrapper.get('input').setValue('Translate')
  await button(wrapper, 'Cancel').trigger('click')

  expect(useAssistantStore().prompts).toEqual([])
  expect(wrapper.find('form').exists()).toBe(false)
})

test('edits a prompt in place', async () => {
  const assistant = useAssistantStore()
  assistant.savePrompt({ name: 'Translate', instruction: 'Translate into English.' })
  const wrapper = mountPrompts()

  await wrapper.get('button[aria-label="Edit Translate"]').trigger('click')
  expect(wrapper.get('input').element.value).toBe('Translate')
  await wrapper.get('textarea').setValue('Translate into Spanish.')
  await wrapper.get('form').trigger('submit')

  expect(assistant.prompts).toHaveLength(1)
  expect(assistant.prompts[0]?.instruction).toBe('Translate into Spanish.')
})

test('asks before deleting a prompt, and names it', async () => {
  const assistant = useAssistantStore()
  assistant.savePrompt({ name: 'Translate', instruction: 'Translate into English.' })
  const wrapper = mountPrompts()

  await wrapper.get('button[aria-label="Delete Translate"]').trigger('click')

  expect(assistant.prompts).toHaveLength(1)
  expect(wrapper.get('dialog').text()).toContain('“Translate” will be deleted')
  expect(button(wrapper, 'Delete').classes()).toContain('bg-danger')
  await button(wrapper, 'Cancel').trigger('click')
  expect(assistant.prompts).toHaveLength(1)
})

test('deletes a prompt once confirmed, with the form that was editing it', async () => {
  const assistant = useAssistantStore()
  assistant.savePrompt({ name: 'Translate', instruction: 'Translate into English.' })
  const wrapper = mountPrompts()
  await wrapper.get('button[aria-label="Edit Translate"]').trigger('click')

  await wrapper.get('button[aria-label="Delete Translate"]').trigger('click')
  await button(wrapper, 'Delete').trigger('click')

  expect(wrapper.find('textarea').exists()).toBe(false)

  expect(assistant.prompts).toEqual([])
  expect(wrapper.text()).toContain('No prompt of your own yet.')
})

test('says when the limit is reached instead of offering a new prompt', () => {
  const assistant = useAssistantStore()
  for (let index = 0; index < promptLimits.count; index += 1) {
    assistant.savePrompt({ name: `Prompt ${index}`, instruction: 'x' })
  }

  const wrapper = mountPrompts()

  expect(wrapper.text()).toContain(`You have reached the limit of ${promptLimits.count} prompts.`)
  expect(wrapper.findAll('button').some((item) => item.text() === 'New prompt')).toBe(false)
})
