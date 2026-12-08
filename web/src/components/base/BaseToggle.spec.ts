import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseToggle from './BaseToggle.vue'

test('shows its label and updates the model', async () => {
  const wrapper = mount(BaseToggle, { props: { label: 'Line numbers', modelValue: false } })
  expect(wrapper.text()).toBe('Line numbers')

  await wrapper.get('input').setValue(true)

  expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
})

test('can be disabled', () => {
  const wrapper = mount(BaseToggle, { props: { label: 'x', modelValue: true, disabled: true } })
  expect(wrapper.get('input').attributes('disabled')).toBeDefined()
})
