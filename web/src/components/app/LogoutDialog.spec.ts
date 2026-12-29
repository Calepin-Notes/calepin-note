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

function eraseButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find((b) => /erase/i.test(b.text()))
}

test('asks for a second confirmation before erasing local data', async () => {
  const wrapper = mountDialog()
  expect(eraseButton(wrapper)?.classes()).not.toContain('bg-danger')

  await eraseButton(wrapper)?.trigger('click')

  expect(eraseButton(wrapper)?.classes()).toContain('bg-danger')
  expect(wrapper.get('[role="alert"]').text()).toContain('notes, notebooks and tags on this device')
  expect(wrapper.emitted('logout')).toBeUndefined()
  expect(wrapper.get('[role="alert"]').text()).toContain('lost for good')
  expect(eraseButton(wrapper)?.text()).toBe('Erase for good')
})

test('signs out erasing local data once confirmed', async () => {
  const wrapper = mountDialog()

  await eraseButton(wrapper)?.trigger('click')
  await eraseButton(wrapper)?.trigger('click')

  expect(wrapper.emitted('logout')).toEqual([[true]])
})

test('asks again after the dialog is reopened', async () => {
  const wrapper = mountDialog()
  await eraseButton(wrapper)?.trigger('click')

  await wrapper.setProps({ open: false })
  await wrapper.setProps({ open: true })

  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

test('shows a failed sign-out inside the dialog', () => {
  const wrapper = mount(LogoutDialog, {
    props: { open: true, pending: false, errorKey: 'common.errors.unknown' },
    global: { plugins: [testI18n()] },
  })

  expect(wrapper.get('dialog [role="alert"]').text()).toBe('Something went wrong. Try again.')
})

test('shows no error by default', () => {
  const wrapper = mountDialog()

  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})
