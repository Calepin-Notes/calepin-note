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

test('shows the parent value again when the parent keeps it, without re-creating the element', async () => {
  const wrapper = mount(BaseSelect, {
    props: { label: 'Pick', options, modelValue: '', placeholder: 'Choose', 'onUpdate:modelValue': () => {} },
  })
  const element = wrapper.get('select').element

  await wrapper.get('select').setValue('b')
  await wrapper.vm.$nextTick()

  expect(wrapper.emitted('update:modelValue')).toEqual([['b']])
  expect(element.value).toBe('')
  expect(wrapper.get('select').element).toBe(element)
})

test('follows a value the parent accepts', async () => {
  const wrapper = mount(BaseSelect, {
    props: {
      label: 'Pick',
      options,
      modelValue: 'a',
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
  })

  await wrapper.get('select').setValue('b')
  await wrapper.vm.$nextTick()

  expect(wrapper.get('select').element.value).toBe('b')
})

test('draws its own arrow in place of the one of the browser, like BaseSearchSelect', () => {
  const wrapper = mount(BaseSelect, { props: { label: 'Pick', options, modelValue: 'a' } })

  expect(wrapper.get('select').classes()).toContain('appearance-none')
  expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
})
