import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { SETTINGS_TABS, type SettingsTab } from '@/helpers/settings_tabs'
import SettingsTabNav from './SettingsTabNav.vue'

async function mountNav(tabs: readonly SettingsTab[], current: SettingsTab) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/settings/:tab', name: 'settings', component: { render: () => null } }],
  })
  await router.push(`/settings/${current}`)
  const wrapper = mount(SettingsTabNav, {
    props: { tabs, current },
    global: { plugins: [testI18n(), router] },
  })
  await flushPromises()
  return wrapper
}

test('links every given tab to its own address', async () => {
  const wrapper = await mountNav(SETTINGS_TABS, 'account')

  expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual(
    SETTINGS_TABS.map((tab) => `/settings/${tab}`)
  )
})

test('labels the navigation and each tab', async () => {
  const wrapper = await mountNav(['account', 'advanced'], 'account')

  expect(wrapper.get('nav').attributes('aria-label')).toBe('Settings sections')
  expect(wrapper.findAll('a').map((link) => link.text())).toEqual(['Account', 'Advanced'])
})

test('marks only the current tab as the current page', async () => {
  const wrapper = await mountNav(SETTINGS_TABS, 'shortcuts')

  const current = wrapper.findAll('a').filter((link) => link.attributes('aria-current') === 'page')
  expect(current.map((link) => link.text())).toEqual(['Shortcuts'])
})

test('renders nothing to pick from an empty list', async () => {
  const wrapper = await mountNav([], 'account')

  expect(wrapper.findAll('a')).toHaveLength(0)
})

test('fades the side where more tabs follow', async () => {
  const width = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(500)

  const wrapper = await mountNav(SETTINGS_TABS, 'account')

  expect(wrapper.get('ul').classes()).toContain('mask-r-from-90%')
  width.mockRestore()
})
