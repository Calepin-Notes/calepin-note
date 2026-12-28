import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { expectAskedAgain } from '@/test/focus'
import { testI18n } from '@/test/i18n'
import type { TwoFactorCodeMode } from '@/helpers/two_factor'
import TwoFactorCodeField from './TwoFactorCodeField.vue'

function mountField(props: { mode?: TwoFactorCodeMode; allowRecovery?: boolean } = {}) {
  const wrapper = mount(TwoFactorCodeField, {
    props: {
      modelValue: '',
      mode: props.mode ?? 'code',
      allowRecovery: props.allowRecovery,
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
      'onUpdate:mode': (value: TwoFactorCodeMode) => wrapper.setProps({ mode: value }),
    },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  return wrapper
}

test('asks for the code of the app with the numeric keyboard and one-time-code autofill', () => {
  const wrapper = mountField()

  const input = wrapper.get('input')
  expect(wrapper.get('label').text()).toBe('Authentication code')
  expect(input.attributes('inputmode')).toBe('numeric')
  expect(input.attributes('autocomplete')).toBe('one-time-code')
  wrapper.unmount()
})

test('updates what is typed', async () => {
  const wrapper = mountField()

  await wrapper.get('input').setValue('123 456')

  expect(wrapper.props('modelValue')).toBe('123 456')
  wrapper.unmount()
})

test('swaps to a recovery code: emptied, plain keyboard, focus in the field', async () => {
  const wrapper = mountField()
  await wrapper.get('input').setValue('123')

  await wrapper.get('button').trigger('click')
  await nextTick()

  const input = wrapper.get('input')
  expect(wrapper.props('mode')).toBe('recovery')
  expect(wrapper.props('modelValue')).toBe('')
  expect(wrapper.get('label').text()).toBe('Recovery code')
  expect(input.attributes('inputmode')).toBe('text')
  expect(input.attributes('autocomplete')).toBe('off')
  expect(wrapper.text()).toContain('XXXXX-XXXXX')
  expect(document.activeElement).toBe(input.element)
  expect(wrapper.get('button').text()).toBe('Use a code from the app')
  wrapper.unmount()
})

test('swaps back to the code of the app', async () => {
  const wrapper = mountField({ mode: 'recovery' })

  await wrapper.get('button').trigger('click')

  expect(wrapper.props('mode')).toBe('code')
  expect(wrapper.get('button').text()).toBe('Use a recovery code')
  wrapper.unmount()
})

test('offers no recovery code when it is not allowed', () => {
  const wrapper = mountField({ allowRecovery: false })

  expect(wrapper.find('button').exists()).toBe(false)
  wrapper.unmount()
})

test('takes the focus when asked', () => {
  const wrapper = mountField()

  ;(wrapper.vm as unknown as { focus: () => void }).focus()

  expect(document.activeElement).toBe(wrapper.get('input').element)
  wrapper.unmount()
})

test('asks again after a refusal: focus in the field, the refused code selected', async () => {
  const wrapper = mountField()
  await wrapper.get('input').setValue('000000')

  ;(wrapper.vm as unknown as { askAgain: () => void }).askAgain()

  expectAskedAgain(wrapper.get('input').element)
  wrapper.unmount()
})
