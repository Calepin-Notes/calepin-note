import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n, setLocale } from '@/i18n'
import { signOutKey } from '@/composables/useSignOut'
import { useAuthStore } from '@/stores/auth'
import { newAccount } from '@/test/onboarding'
import AccountMenu from './AccountMenu.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  setLocale('en')
})
afterEach(() => setLocale('en'))

function mountMenu({
  email = 'alice@example.test',
  align,
}: { email?: string; align?: 'left' | 'right' } = {}) {
  const empty = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: empty },
      { path: '/settings/:tab', name: 'settings', component: empty },
    ],
  })
  if (email) useAuthStore().user = newAccount({ email })
  const signOut = vi.fn()
  const wrapper = mount(AccountMenu, {
    props: { align },
    global: { plugins: [i18n, router], provide: { [signOutKey as symbol]: signOut } },
  })
  return { wrapper, router, signOut }
}

const item = (wrapper: ReturnType<typeof mountMenu>['wrapper'], text: string) => {
  const found = wrapper.findAll('[role^="menuitem"]').find((candidate) => candidate.text() === text)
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

test('tells the language in use and changes it', async () => {
  const { wrapper } = mountMenu()
  await wrapper.get('button').trigger('click')
  expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Language')
  expect(item(wrapper, 'English').attributes('aria-checked')).toBe('true')

  await item(wrapper, 'Français').trigger('click')

  expect(i18n.global.locale.value).toBe('fr')
  expect(wrapper.get('button').attributes('aria-label')).toBe('Compte : alice@example.test')
})

test('goes to the settings', async () => {
  const { wrapper, router } = mountMenu()
  await wrapper.get('button').trigger('click')

  await item(wrapper, 'Settings').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('settings')
})

test('asks to sign out', async () => {
  const { wrapper, signOut } = mountMenu()
  await wrapper.get('button').trigger('click')

  await item(wrapper, 'Sign out').trigger('click')

  expect(signOut).toHaveBeenCalledOnce()
})

test('opens to the right of its button near the left edge', async () => {
  const { wrapper } = mountMenu({ align: 'left' })
  await wrapper.get('button').trigger('click')

  expect(wrapper.get('[role="menu"]').classes()).toContain('left-0')
})

test('does not fail without an account', () => {
  expect(mountMenu({ email: '' }).wrapper.get('button').text()).toBe('')
})
