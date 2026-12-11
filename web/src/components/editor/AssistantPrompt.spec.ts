import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { presetInstructions } from '@/helpers/assistant_prompts'
import { testI18n } from '@/test/i18n'
import AssistantPrompt from './AssistantPrompt.vue'

function mountPrompt(props: Partial<InstanceType<typeof AssistantPrompt>['$props']> = {}) {
  return mount(AssistantPrompt, {
    props: { placement: { left: 12, top: 40 }, prompts: [], ...props },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

test('sits at its placement and focuses the instruction field', () => {
  const wrapper = mountPrompt()

  expect(wrapper.attributes('style')).toContain('left: 12px')
  expect(wrapper.attributes('style')).toContain('top: 40px')
  expect(document.activeElement).toBe(wrapper.get('input').element)
  wrapper.unmount()
})

test('anchors by its bottom when placed above the passage', () => {
  const wrapper = mountPrompt({ placement: { left: 0, bottom: 90 } })

  expect(wrapper.attributes('style')).toContain('bottom: 90px')
  expect(wrapper.attributes('style')).not.toContain('top:')
  wrapper.unmount()
})

test('submits the typed instruction', async () => {
  const wrapper = mountPrompt()

  await wrapper.get('input').setValue('Make it formal')
  await wrapper.get('form').trigger('submit')

  expect(wrapper.emitted('submit')).toEqual([['Make it formal']])
  wrapper.unmount()
})

test('does not submit a blank instruction', async () => {
  const wrapper = mountPrompt()

  await wrapper.get('input').setValue('   ')
  await wrapper.get('form').trigger('submit')

  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  expect(wrapper.emitted('submit')).toBeUndefined()
  wrapper.unmount()
})

test('offers the six presets and submits the instruction of the chosen one', async () => {
  const wrapper = mountPrompt()

  expect(wrapper.findAll('[data-preset]').map((button) => button.text())).toEqual([
    'Fix spelling and grammar',
    'Summarize',
    'Reformat',
    'Convert to a table',
    'Convert to a list',
    'Mermaid diagram',
  ])
  await wrapper.get('[data-preset="table"]').trigger('click')

  expect(wrapper.emitted('submit')).toEqual([[presetInstructions.table]])
  wrapper.unmount()
})

test('offers the user prompts, and hides their section when there are none', async () => {
  const empty = mountPrompt()
  expect(empty.find('section[aria-label="Your prompts"]').exists()).toBe(false)
  empty.unmount()
  const wrapper = mountPrompt({
    prompts: [{ id: 'a', name: 'Translate', instruction: 'Translate into English.' }],
  })

  await wrapper.get('section[aria-label="Your prompts"] button').trigger('click')

  expect(wrapper.emitted('submit')).toEqual([['Translate into English.']])
  wrapper.unmount()
})

test('asks to close on Escape and on Cancel', async () => {
  const wrapper = mountPrompt()

  await wrapper.trigger('keydown', { key: 'Escape' })
  await wrapper.findAll('button').at(-1)?.trigger('click')

  expect(wrapper.emitted('cancel')).toHaveLength(2)
  wrapper.unmount()
})
