import { expect, test, vi } from 'vitest'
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

test('asks for a reload when a newer version took the database over', async () => {
  const reload = vi.fn()
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload })
  const wrapper = mount(LibraryLoadError, {
    props: { pending: false, outdated: true },
    global: { plugins: [testI18n()] },
  })

  expect(wrapper.get('[role="alert"]').text()).toContain('updated in another tab')
  await wrapper.get('button').trigger('click')

  expect(reload).toHaveBeenCalledOnce()
  expect(wrapper.emitted('retry')).toBeUndefined()
  vi.restoreAllMocks()
})
