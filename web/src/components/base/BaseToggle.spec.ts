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

test('describes the checkbox with its hint', () => {
  const wrapper = mount(BaseToggle, {
    props: { label: 'Titles', hint: 'Sends the address.', modelValue: true },
  })

  const hint = wrapper.get('p')

  expect(hint.text()).toBe('Sends the address.')
  expect(wrapper.get('input').attributes('aria-describedby')).toBe(hint.attributes('id'))
})

test('has no description without a hint', () => {
  const wrapper = mount(BaseToggle, { props: { label: 'x', modelValue: true } })

  expect(wrapper.find('p').exists()).toBe(false)
  expect(wrapper.get('input').attributes('aria-describedby')).toBeUndefined()
})
