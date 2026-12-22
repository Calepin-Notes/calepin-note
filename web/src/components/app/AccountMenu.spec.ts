import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import AccountMenu from './AccountMenu.vue'

function mountMenu(email = 'alice@example.test') {
  const empty = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: empty },
      { path: '/settings/:tab', name: 'settings', component: empty },
    ],
  })
  const wrapper = mount(AccountMenu, { props: { email }, global: { plugins: [testI18n(), router] } })
  return { wrapper, router }
}

const item = (wrapper: ReturnType<typeof mountMenu>['wrapper'], text: string) => {
  const found = wrapper.findAll('[role="menuitem"]').find((candidate) => candidate.text() === text)
  if (!found) throw new Error(`No item ${text}`)
  return found
}

test('shows the initial, and names the account on the button and in the menu', async () => {
  const { wrapper } = mountMenu()
  const trigger = wrapper.get('button')

  expect(trigger.text()).toBe('A')
  expect(trigger.attributes('aria-label')).toBe('Account: alice@example.test')
  await trigger.trigger('click')

  expect(wrapper.get('[role="menu"]').text()).toContain('Signed in as alice@example.test')
})

test('goes to the settings', async () => {
  const { wrapper, router } = mountMenu()
  await wrapper.get('button').trigger('click')

  await item(wrapper, 'Settings').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('settings')
})

test('asks to sign out', async () => {
  const { wrapper } = mountMenu()
  await wrapper.get('button').trigger('click')

  await item(wrapper, 'Sign out').trigger('click')

  expect(wrapper.emitted('logout')).toHaveLength(1)
})

test('does not fail without an address', () => {
  expect(mountMenu('').wrapper.get('button').text()).toBe('')
})
