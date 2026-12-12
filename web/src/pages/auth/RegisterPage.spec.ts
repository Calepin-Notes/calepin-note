import { beforeEach, expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import RegisterPage from './RegisterPage.vue'

beforeEach(() => {
  setActivePinia(createPinia())
})

async function mountPage() {
  const blank = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: blank },
      { path: '/login', name: 'login', component: blank },
      { path: '/register', name: 'register', component: RegisterPage },
      { path: '/legal/:page', name: 'legal', component: blank },
    ],
  })
  await router.push('/register')
  const wrapper = mount(RegisterPage, { global: { plugins: [testI18n(), router] } })
  await flushPromises()
  return wrapper
}

test('says that creating an account accepts the terms, with links, and no checkbox', async () => {
  const wrapper = await mountPage()

  const consent = wrapper.get('[data-testid="register-consent"]')

  expect(consent.text()).toBe('By creating an account you accept the terms of use and the privacy policy.')
  expect(consent.findAll('a').map((link) => link.attributes('href'))).toEqual([
    '/legal/terms',
    '/legal/privacy',
  ])
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
})

test('shows the legal links under the form', async () => {
  const wrapper = await mountPage()

  expect(wrapper.find('[data-testid="legal-links"]').exists()).toBe(true)
})
