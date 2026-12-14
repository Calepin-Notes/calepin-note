import { afterEach, expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { useStorageStore } from '@/stores/storage'
import { resetTheme } from '@/composables/useTheme'
import SettingsPage from './SettingsPage.vue'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
  localStorage.clear()
  resetTheme()
})

async function mountPage(pinia: Pinia = createPinia()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings', name: 'settings', component: SettingsPage },
    ],
  })
  await router.push({ name: 'settings' })
  const wrapper = mount(SettingsPage, { global: { plugins: [testI18n(), pinia, router] } })
  await flushPromises()
  return { wrapper, router }
}

test('shows its title, the appearance, storage and templates sections', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('h1').text()).toBe('Settings')
  expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(
    expect.arrayContaining(['Appearance', 'Storage and offline', 'Templates', 'Security'])
  )
})

test('leads back to the notes', async () => {
  const { wrapper, router } = await mountPage()

  const back = wrapper.get('a')
  await back.trigger('click')
  await flushPromises()

  expect(back.text()).toBe('Back to notes')
  expect(back.classes()).toContain('rounded-control')
  expect(router.currentRoute.value.name).toBe('home')
})

test('shows the answer of the first-launch request made while it was opening', async () => {
  let grant: (granted: boolean) => void = () => undefined
  let persisted = false
  // happy-dom has no Storage API: defined for this test only.
  Object.defineProperty(navigator, 'storage', {
    value: {
      persisted: () => Promise.resolve(persisted),
      persist: () => new Promise<boolean>((resolve) => (grant = resolve)),
    },
    configurable: true,
  })
  const pinia = createPinia()
  setActivePinia(pinia)
  void useStorageStore().requestOnFirstLaunch()
  const { wrapper } = await mountPage(pinia)
  expect(wrapper.get('[data-testid="storage-persistence"]').text()).toContain('Loading…')

  persisted = true
  grant(true)
  await flushPromises()

  expect(wrapper.get('[data-testid="storage-persistence-state"]').text()).toBe('Granted')
})

test('ends with the account deletion section', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.findAll('h2').at(-1)?.text()).toBe('Delete account')
})
