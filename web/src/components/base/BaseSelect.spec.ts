import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseSelect from './BaseSelect.vue'

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
]

test('binds the selected value', async () => {
  const wrapper = mount(BaseSelect, { props: { label: 'Pick', options, modelValue: 'a' } })
  expect(wrapper.get('label').attributes('for')).toBe(wrapper.get('select').attributes('id'))

  await wrapper.get('select').setValue('b')

  expect(wrapper.emitted('update:modelValue')).toEqual([['b']])
})

test('can hide the label visually and show a placeholder', () => {
  const wrapper = mount(BaseSelect, {
    props: { label: 'Pick', options, modelValue: '', hideLabel: true, placeholder: 'Choose' },
  })
  expect(wrapper.get('label').classes()).toContain('sr-only')
  expect(wrapper.findAll('option')[0]?.text()).toBe('Choose')
})

test('can be disabled', () => {
  const wrapper = mount(BaseSelect, { props: { label: 'Pick', options, modelValue: 'a', disabled: true } })
  expect(wrapper.get('select').attributes('disabled')).toBeDefined()
})
