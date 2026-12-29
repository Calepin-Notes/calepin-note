import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseTextField from './BaseTextField.vue'

test('links the label to the input and updates the model', async () => {
  const wrapper = mount(BaseTextField, {
    props: {
      label: 'Email',
      modelValue: '',
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
  })
  const input = wrapper.get('input')
  expect(wrapper.get('label').attributes('for')).toBe(input.attributes('id'))
  await input.setValue('a@b.test')
  expect(wrapper.props('modelValue')).toBe('a@b.test')
})

test('shows the hint, or the error instead with aria-invalid', () => {
  const withHint = mount(BaseTextField, { props: { label: 'L', modelValue: '', hint: 'Help' } })
  expect(withHint.text()).toContain('Help')
  expect(withHint.get('input').attributes('aria-invalid')).toBeUndefined()

  const withError = mount(BaseTextField, {
    props: { label: 'L', modelValue: '', hint: 'Help', error: 'Bad' },
  })
  expect(withError.text()).toContain('Bad')
  expect(withError.text()).not.toContain('Help')
  expect(withError.get('input').attributes('aria-invalid')).toBe('true')
  // Never color alone: the message comes with an icon, which the hint has not.
  expect(withError.find('p svg').exists()).toBe(true)
  expect(withHint.find('p svg').exists()).toBe(false)
})

test('passes a length limit to the input', () => {
  const wrapper = mount(BaseTextField, { props: { label: 'L', modelValue: '', maxlength: 12 } })

  expect(wrapper.get('input').attributes('maxlength')).toBe('12')
  expect(
    mount(BaseTextField, { props: { label: 'L', modelValue: '' } })
      .get('input')
      .attributes('maxlength')
  ).toBeUndefined()
})

test('asks for the numeric keyboard only when told to', () => {
  const plain = mount(BaseTextField, { props: { label: 'L', modelValue: '' } })
  expect(plain.get('input').attributes('inputmode')).toBeUndefined()

  const numeric = mount(BaseTextField, {
    props: { label: 'Code', modelValue: '', inputmode: 'numeric', autocomplete: 'one-time-code' },
  })
  expect(numeric.get('input').attributes('inputmode')).toBe('numeric')
  expect(numeric.get('input').attributes('autocomplete')).toBe('one-time-code')
})

test('takes the focus when asked', () => {
  const wrapper = mount(BaseTextField, { props: { label: 'L', modelValue: '' }, attachTo: document.body })

  ;(wrapper.vm as unknown as { focus: () => void }).focus()

  expect(document.activeElement).toBe(wrapper.get('input').element)
  wrapper.unmount()
})

test('after a refusal, takes the focus with its text selected', () => {
  const wrapper = mount(BaseTextField, {
    props: { label: 'L', modelValue: 'typed' },
    attachTo: document.body,
  })

  ;(wrapper.vm as unknown as { askAgain: () => void }).askAgain()

  const input = wrapper.get('input').element
  expect(document.activeElement).toBe(input)
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'typed'.length])
  wrapper.unmount()
})
