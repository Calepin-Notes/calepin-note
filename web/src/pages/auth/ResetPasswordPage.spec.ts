import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { testI18n } from '@/test/i18n'
import ResetPasswordPage from './ResetPasswordPage.vue'

beforeEach(() => {
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

test('asks for the password again when it is refused', async () => {
  vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
    new ApiError(422, 'E_VALIDATION_ERROR', { password: { rule: 'minLength', message: 'x' } })
  )
  const blank = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: blank },
      { path: '/forgot-password', name: 'forgot-password', component: blank },
      { path: '/reset-password', component: ResetPasswordPage },
      { path: '/:rest(.*)*', component: blank },
    ],
  })
  await router.push('/reset-password?token=abc')
  const wrapper = mount(ResetPasswordPage, {
    global: { plugins: [testI18n(), router] },
    attachTo: document.body,
  })

  await wrapper.get('input[type="password"]').setValue('short')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Must be at least 10 characters.')
  expect(document.activeElement).toBe(wrapper.get('input[type="password"]').element)
  wrapper.unmount()
})
