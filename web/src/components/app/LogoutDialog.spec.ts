import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import LogoutDialog from './LogoutDialog.vue'

function mountDialog() {
  return mount(LogoutDialog, { props: { open: true, pending: false }, global: { plugins: [testI18n()] } })
}

test('signs out keeping local data', async () => {
  const wrapper = mountDialog()
  await wrapper
    .findAll('button')
    .find((b) => b.text() === 'Sign out')
    ?.trigger('click')
  expect(wrapper.emitted('logout')).toEqual([[false]])
})

test('signs out erasing local data', async () => {
  const wrapper = mountDialog()
  await wrapper
    .findAll('button')
    .find((b) => b.text().includes('erase'))
    ?.trigger('click')
  expect(wrapper.emitted('logout')).toEqual([[true]])
})
