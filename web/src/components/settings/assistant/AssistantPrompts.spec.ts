import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { promptLimits } from '@/helpers/assistant_prompts'
import { useAssistantPromptsStore } from '@/stores/assistant_prompts'
import { useLibraryStore } from '@/stores/library'
import { testI18n } from '@/test/i18n'
import { eventually, startTestLibrary } from '@/test/library'
import AssistantPrompts from './AssistantPrompts.vue'

beforeEach(async () => {
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

/** The store holding one prompt, already on screen. */
async function withPrompt() {
  const prompts = useAssistantPromptsStore()
  await prompts.save({ name: 'Translate', instruction: 'Translate into English.' })
  await eventually(() => expect(prompts.all).toHaveLength(1))
  return prompts
}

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

  await eventually(() => expect(rows(wrapper)).toHaveLength(1))
  expect(useAssistantPromptsStore().all).toMatchObject([
    { name: 'Translate', instruction: 'Translate into English.' },
  ])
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

  expect(useAssistantPromptsStore().all).toEqual([])
  expect(wrapper.find('form').exists()).toBe(false)
})

test('edits a prompt in place', async () => {
  const prompts = await withPrompt()
  const wrapper = mountPrompts()

  await wrapper.get('button[aria-label="Edit Translate"]').trigger('click')
  expect(wrapper.get('input').element.value).toBe('Translate')
  await wrapper.get('textarea').setValue('Translate into Spanish.')
  await wrapper.get('form').trigger('submit')

  await eventually(() => expect(prompts.all[0]?.instruction).toBe('Translate into Spanish.'))
  expect(prompts.all).toHaveLength(1)
})

test('asks before deleting a prompt, and names it', async () => {
  const prompts = await withPrompt()
  const wrapper = mountPrompts()

  await wrapper.get('button[aria-label="Delete Translate"]').trigger('click')

  expect(prompts.all).toHaveLength(1)
  expect(wrapper.get('dialog').text()).toContain('“Translate” will be deleted')
  expect(button(wrapper, 'Delete').classes()).toContain('bg-danger')
  await button(wrapper, 'Cancel').trigger('click')
  expect(prompts.all).toHaveLength(1)
})

test('deletes a prompt once confirmed, with the form that was editing it', async () => {
  const prompts = await withPrompt()
  const wrapper = mountPrompts()
  await wrapper.get('button[aria-label="Edit Translate"]').trigger('click')

  await wrapper.get('button[aria-label="Delete Translate"]').trigger('click')
  await button(wrapper, 'Delete').trigger('click')

  await eventually(() => expect(wrapper.find('textarea').exists()).toBe(false))
  await eventually(() => expect(prompts.all).toEqual([]))
  expect(wrapper.text()).toContain('No prompt of your own yet.')
})

test('says when the limit is reached instead of offering a new prompt', async () => {
  const prompts = useAssistantPromptsStore()
  for (let index = 0; index < promptLimits.count; index += 1) {
    await prompts.save({ name: `Prompt ${index}`, instruction: 'x' })
  }

  await eventually(() => expect(prompts.canAdd).toBe(false))
  const wrapper = mountPrompts()

  expect(wrapper.text()).toContain(`You have reached the limit of ${promptLimits.count} prompts.`)
  expect(wrapper.findAll('button').some((item) => item.text() === 'New prompt')).toBe(false)
})
