import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { resetTheme } from '@/composables/useTheme'
import ConfirmEmailChangePage from './ConfirmEmailChangePage.vue'

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

async function mountPage(target: string) {
  const blank = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: blank },
      { path: '/login', name: 'login', component: blank },
      { path: '/confirm-email-change', name: 'confirm-email-change', component: ConfirmEmailChangePage },
    ],
  })
  await router.push(target)
  const wrapper = mount(ConfirmEmailChangePage, { global: { plugins: [testI18n(), router] } })
  await flushPromises()
  return wrapper
}

test('confirms the change with the token of the link', async () => {
  const confirm = vi.spyOn(accountApi, 'confirmEmailChange').mockResolvedValue()

  const wrapper = await mountPage('/confirm-email-change?token=abc')

  expect(confirm).toHaveBeenCalledWith({ token: 'abc' })
  expect(wrapper.text()).toContain('Your email address was changed.')
})

test('says when the link is invalid or expired', async () => {
  vi.spyOn(accountApi, 'confirmEmailChange').mockRejectedValue(new ApiError(400, 'E_INVALID_TOKEN'))

  const wrapper = await mountPage('/confirm-email-change?token=abc')

  expect(wrapper.text()).toContain('This link is invalid or has expired.')
})

test('says when the link has no token, and calls nothing', async () => {
  const confirm = vi.spyOn(accountApi, 'confirmEmailChange')

  const wrapper = await mountPage('/confirm-email-change')

  expect(confirm).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('This link is incomplete.')
})
