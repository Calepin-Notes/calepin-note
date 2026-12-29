import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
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
  const wrapper = mount(RegisterPage, { global: { plugins: [testI18n(), router] }, attachTo: document.body })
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

test.each([
  ['the address when it is taken', new ApiError(409, 'E_EMAIL_TAKEN'), 'email'],
  [
    'the password when it is too short',
    new ApiError(422, 'E_VALIDATION_ERROR', { password: { rule: 'minLength', message: 'x' } }),
    'password',
  ],
])('asks again for %s', async (_name, error, type) => {
  vi.spyOn(authApi, 'register').mockRejectedValue(error)
  const wrapper = await mountPage()

  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(document.activeElement).toBe(wrapper.get(`input[type="${type}"]`).element)
  wrapper.unmount()
})
