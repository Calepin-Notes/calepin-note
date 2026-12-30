import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { resetTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import VerifyEmailPage from './VerifyEmailPage.vue'

const verified: AuthUser = {
  id: 'u1',
  email: 'a@b.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: null,
  themeStepSeen: false,
  twoFactorEnabled: false,
  mcpEnabled: true,
  onboardingCompleted: false,
  lastSeenVersion: null,
  plan: 'free',
  createdAt: '2026-12-10T00:00:00.000Z',
}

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
      { path: '/verify-email', name: 'verify-email', component: VerifyEmailPage },
    ],
  })
  await router.push(target)
  const wrapper = mount(VerifyEmailPage, { global: { plugins: [testI18n(), router] } })
  return wrapper
}

const continueLink = (wrapper: Awaited<ReturnType<typeof mountPage>>) =>
  wrapper.findAll('a').filter((link) => link.text() === 'Continue')

test('hides the way on while the address is being confirmed', async () => {
  vi.spyOn(authApi, 'verifyEmail').mockReturnValue(new Promise(() => undefined))

  const wrapper = await mountPage('/verify-email?token=abc')
  await flushPromises()

  expect(wrapper.text()).toContain('Confirming your address…')
  expect(continueLink(wrapper)).toHaveLength(0)
})

test('offers the way on once the address is confirmed', async () => {
  vi.spyOn(authApi, 'verifyEmail').mockResolvedValue(verified)

  const wrapper = await mountPage('/verify-email?token=abc')
  await flushPromises()

  expect(wrapper.text()).toContain('Your email address is confirmed.')
  expect(continueLink(wrapper)).toHaveLength(1)
})

test('offers the way on when the confirmation fails', async () => {
  vi.spyOn(authApi, 'verifyEmail').mockRejectedValue(new ApiError(400, 'E_INVALID_TOKEN'))

  const wrapper = await mountPage('/verify-email?token=abc')
  await flushPromises()

  expect(continueLink(wrapper)).toHaveLength(1)
})

test('offers the way on at once for a link without its token', async () => {
  const verify = vi.spyOn(authApi, 'verifyEmail')

  const wrapper = await mountPage('/verify-email')
  await flushPromises()

  expect(wrapper.text()).toContain('This link is incomplete.')
  expect(continueLink(wrapper)).toHaveLength(1)
  expect(verify).not.toHaveBeenCalled()
})
