import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type RouteComponent } from 'vue-router'
import { testI18n } from '@/test/i18n'
import App from './App.vue'

beforeEach(() => localStorage.clear())

const page = { template: '<p>The page</p>' }

/** The app opening on a page whose file is `load`. */
async function open(load: () => Promise<RouteComponent>) {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: load },
      { path: '/other', component: page },
      { path: '/broken', component: () => Promise.reject(new TypeError('No file')) },
    ],
  })
  const wrapper = mount(App, { global: { plugins: [createPinia(), testI18n(), router] } })
  await flushPromises()
  return { wrapper, router }
}

test('shows the first page once its file is there', async () => {
  const { wrapper } = await open(() => Promise.resolve(page))

  expect(wrapper.text()).toContain('The page')
  expect(wrapper.find('[data-testid="startup-screen"]').exists()).toBe(false)
})

test('says so when the first page cannot load, instead of loading for ever', async () => {
  const { wrapper } = await open(() => Promise.reject(new TypeError('No file')))

  expect(wrapper.get('[role="alert"]').text()).toContain('could not load')
  expect(wrapper.text()).not.toContain('Loading…')
})

test('a page that cannot load later leaves the one shown', async () => {
  const { wrapper, router } = await open(() => Promise.resolve(page))

  await router.push('/broken').catch(() => undefined)
  await flushPromises()

  expect(wrapper.text()).toContain('The page')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})
