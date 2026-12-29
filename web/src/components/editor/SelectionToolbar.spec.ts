import { expect, test } from 'vitest'
import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { openAssistant } from '@/editor/assistant'
import { toggleBold } from '@/editor/formatting'
import { testI18n } from '@/test/i18n'
import SelectionToolbar from './SelectionToolbar.vue'

test('sits at the given position and runs the chosen command', async () => {
  const wrapper = mount(SelectionToolbar, {
    props: { top: 40, left: 12 },
    global: { plugins: [testI18n(), createPinia()] },
  })

  expect(wrapper.attributes('style')).toContain('top: 40px')
  expect(wrapper.findAll('button')).toHaveLength(12)
  await wrapper.get('button[aria-label="Bold"]').trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(toggleBold)
})

test('moves between buttons with the arrows and asks to leave on Escape', async () => {
  const wrapper = mount(SelectionToolbar, {
    props: { top: 0, left: 0 },
    global: { plugins: [testI18n(), createPinia()] },
    attachTo: document.body,
  })
  ;(wrapper.vm as unknown as { focusFirst: () => void }).focusFirst()
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Bold')

  await wrapper.get('[role="toolbar"]').trigger('keydown', { key: 'ArrowRight' })
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Italic')
  await wrapper.get('[role="toolbar"]').trigger('keydown', { key: 'Escape' })

  expect(wrapper.emitted('escape')).toHaveLength(1)
  wrapper.unmount()
})

test('offers the AI assistant first when it is on, and not otherwise', async () => {
  const off = mount(SelectionToolbar, {
    props: { top: 0, left: 0 },
    global: { plugins: [testI18n(), createPinia()] },
  })
  const on = mount(SelectionToolbar, {
    props: { top: 0, left: 0, assistant: true },
    global: { plugins: [testI18n(), createPinia()] },
  })

  expect(off.find('button[aria-label="Edit with AI"]').exists()).toBe(false)
  expect(on.findAll('button')[0]?.attributes('aria-label')).toBe('Edit with AI')
  await on.findAll('button')[0]?.trigger('click')

  expect(on.emitted('run')?.[0]?.[0]).toBe(openAssistant)
})
