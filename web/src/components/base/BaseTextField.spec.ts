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
