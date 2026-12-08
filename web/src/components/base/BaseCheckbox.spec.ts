import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseCheckbox from './BaseCheckbox.vue'

test('toggles through the model', async () => {
  const wrapper = mount(BaseCheckbox, { props: { label: 'Select', modelValue: false } })
  expect(wrapper.get('input').attributes('aria-label')).toBe('Select')

  await wrapper.get('input').setValue(true)

  expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
})

test('supports the indeterminate state', () => {
  const wrapper = mount(BaseCheckbox, { props: { label: 'All', modelValue: false, indeterminate: true } })
  expect((wrapper.get('input').element as HTMLInputElement).indeterminate).toBe(true)
})
