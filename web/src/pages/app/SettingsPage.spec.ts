import { afterEach, expect, test } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { useStorageStore } from '@/stores/storage'
import { resetTheme } from '@/composables/useTheme'
import type { SettingsTab } from '@/helpers/settings_tabs'
import SettingsPage from './SettingsPage.vue'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
  localStorage.clear()
  resetTheme()
})

async function mountPage(pinia: Pinia = createPinia(), tab: SettingsTab = 'account') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: SettingsPage },
    ],
  })
  await router.push({ name: 'settings', params: { tab } })
  const wrapper = mount(SettingsPage, { global: { plugins: [testI18n(), pinia, router] } })
  await flushPromises()
  return { wrapper, router }
}

const headings = (wrapper: VueWrapper) => wrapper.findAll('h2').map((heading) => heading.text())

test('shows its title and a link per tab, without the desktop-only one on the web', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('h1').text()).toBe('Settings')
  expect(wrapper.get('nav[aria-label="Settings sections"]').findAll('a').map((link) => link.text())).toEqual([
    'Account',
    'Appearance',
    'Notes',
    'Shortcuts',
    'AI and agents',
    'About',
  ])
})

test.each<[SettingsTab, string[]]>([
  ['account', ['Account', 'Security', 'Delete account']],
  ['appearance', ['Appearance']],
  ['notes', ['Storage and offline', 'Import', 'Templates']],
  ['shortcuts', ['Keyboard shortcuts']],
  ['ai', ['AI assistant', 'AI agents']],
  ['about', ['Legal information']],
])('the %s tab shows its sections only', async (tab, titles) => {
  const { wrapper } = await mountPage(createPinia(), tab)

  expect(headings(wrapper)).toEqual(titles)
})

test('marks the open tab as the current page', async () => {
  const { wrapper } = await mountPage(createPinia(), 'notes')

  expect(wrapper.get('[aria-current="page"]').text()).toBe('Notes')
})

test('opens another tab from its link', async () => {
  const { wrapper, router } = await mountPage()

  await wrapper.get('[data-testid="settings-tab-ai"]').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.fullPath).toBe('/settings/ai')
  expect(headings(wrapper)).toContain('AI assistant')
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
  const { wrapper } = await mountPage(pinia, 'notes')
  expect(wrapper.get('[data-testid="storage-persistence"]').text()).toContain('Loading…')

  persisted = true
  grant(true)
  await flushPromises()

  expect(wrapper.get('[data-testid="storage-persistence-state"]').text()).toBe('Granted')
})
