import { expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseSearchField from './BaseSearchField.vue'

const mountField = (props: Record<string, unknown> = {}, options = {}) =>
  mount(BaseSearchField, {
    props: { modelValue: '', label: 'Search notes', ...props },
    attachTo: document.body,
    ...options,
  })

test('names the input for screen readers, and shows the label when asked', () => {
  const hidden = mountField()
  const shown = mountField({ labelShown: true })

  expect(hidden.get('input').attributes('aria-label')).toBe('Search notes')
  expect(hidden.find('label').exists()).toBe(false)
  expect(shown.get('input').attributes('aria-label')).toBeUndefined()
  expect(shown.get(`label[for="${shown.get('input').attributes('id')}"]`).text()).toBe('Search notes')
  hidden.unmount()
  shown.unmount()
})

test('empties the field, then gives it the focus back', async () => {
  const wrapper = mountField({ modelValue: 'plan', clearLabel: 'Clear' })

  await wrapper.get('button[aria-label="Clear"]').trigger('click')

  expect(wrapper.emitted('update:modelValue')).toEqual([['']])
  expect(document.activeElement).toBe(wrapper.get('input').element)
  wrapper.unmount()
})

test('has no clear button on an empty field, nor without a name for it', () => {
  const empty = mountField({ clearLabel: 'Clear' })
  const unnamed = mountField({ modelValue: 'plan' })

  expect(empty.find('button').exists()).toBe(false)
  expect(unnamed.find('button').exists()).toBe(false)
  empty.unmount()
  unnamed.unmount()
})

test('gives attributes and listeners to the input, the class to the whole', async () => {
  const onKeydown = vi.fn()
  const wrapper = mountField({}, { attrs: { role: 'combobox', class: 'grow', onKeydown } })

  await wrapper.get('input').trigger('keydown', { key: 'Enter' })

  expect(wrapper.get('input').attributes('role')).toBe('combobox')
  expect(wrapper.get('input').classes()).not.toContain('grow')
  expect(wrapper.classes()).toContain('grow')
  expect(onKeydown).toHaveBeenCalledOnce()
  wrapper.unmount()
})
