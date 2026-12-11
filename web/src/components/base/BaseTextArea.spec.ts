import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseTextArea from './BaseTextArea.vue'

test('binds its value and names the field with its label', async () => {
  const wrapper = mount(BaseTextArea, {
    props: { label: 'Instruction', modelValue: 'Hello', maxlength: 20 },
    attachTo: document.body,
  })
  const field = wrapper.get('textarea')

  expect(field.element.value).toBe('Hello')
  expect(wrapper.get('label').attributes('for')).toBe(field.attributes('id'))
  expect(field.attributes('maxlength')).toBe('20')
  await field.setValue('Changed')

  expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['Changed'])
  wrapper.unmount()
})

test('describes the field with its hint', () => {
  const wrapper = mount(BaseTextArea, { props: { label: 'Instruction', modelValue: '', hint: 'Sent as is' } })
  const field = wrapper.get('textarea')

  expect(wrapper.get(`#${field.attributes('aria-describedby')}`).text()).toBe('Sent as is')
})

test('has no description without a hint', () => {
  const wrapper = mount(BaseTextArea, { props: { label: 'Instruction', modelValue: '' } })

  expect(wrapper.get('textarea').attributes('aria-describedby')).toBeUndefined()
})
