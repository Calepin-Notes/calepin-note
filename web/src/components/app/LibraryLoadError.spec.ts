import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import LibraryLoadError from './LibraryLoadError.vue'

function mountError(pending = false) {
  return mount(LibraryLoadError, { props: { pending }, global: { plugins: [testI18n()] } })
}

test('explains the failure in an alert', () => {
  const wrapper = mountError()

  expect(wrapper.get('[role="alert"]').text()).toContain('could not be opened')
})

test('emits retry when the button is clicked', async () => {
  const wrapper = mountError()

  await wrapper.get('button').trigger('click')

  expect(wrapper.emitted('retry')).toHaveLength(1)
})

test('disables the button while retrying', () => {
  const wrapper = mountError(true)

  expect(wrapper.get('button').attributes('disabled')).toBeDefined()
})
