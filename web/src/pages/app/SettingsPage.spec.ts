import { afterEach, expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import SettingsPage from './SettingsPage.vue'

afterEach(() => Reflect.deleteProperty(navigator, 'storage'))

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings', name: 'settings', component: SettingsPage },
    ],
  })
  await router.push({ name: 'settings' })
  const wrapper = mount(SettingsPage, { global: { plugins: [testI18n(), createPinia(), router] } })
  await flushPromises()
  return { wrapper, router }
}

test('shows its title and the storage section', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('h1').text()).toBe('Settings')
  expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['Storage and offline'])
})

test('leads back to the notes', async () => {
  const { wrapper, router } = await mountPage()

  const back = wrapper.get('a')
  await back.trigger('click')
  await flushPromises()

  expect(back.text()).toBe('Back to notes')
  expect(router.currentRoute.value.name).toBe('home')
})
