import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import { authApi } from '@/api/auth'
import { ApiError, toApiError } from '@/api/errors'
import { accountDeletionApi } from '@/api/account_deletion'
import { buttonByText } from '@/test/components'
import { useAuthStore } from '@/stores/auth'
import { resetTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import LoginPage from './LoginPage.vue'

const user: AuthUser = {
  id: 'u1',
  email: 'a@b.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  twoFactorEnabled: true,
  mcpEnabled: true,
  onboardingCompleted: true,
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

async function mountPage(target = '/login') {
  const blank = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: blank },
      { path: '/settings', name: 'settings', component: blank },
      { path: '/login', name: 'login', component: LoginPage },
      { path: '/register', name: 'register', component: blank },
      { path: '/forgot-password', name: 'forgot-password', component: blank },
    ],
  })
  await router.push(target)
  const wrapper = mount(LoginPage, { global: { plugins: [testI18n(), router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

type Page = Awaited<ReturnType<typeof mountPage>>['wrapper']

async function submitPassword(wrapper: Page) {
  await wrapper.get('input[type="email"]').setValue(user.email)
  await wrapper.get('input[type="password"]').setValue('secret-password')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

async function submitCode(wrapper: Page, code: string) {
  await wrapper.get('[data-testid="two-factor-step"] input').setValue(code)
  await wrapper.get('[data-testid="two-factor-step"]').trigger('submit')
  await flushPromises()
}

test('opens the app at once for an account without two-factor authentication', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ ...user, twoFactorEnabled: false })
  const { wrapper, router } = await mountPage()

  await submitPassword(wrapper)

  expect(router.currentRoute.value.name).toBe('home')
  expect(useAuthStore().isAuthenticated).toBe(true)
  wrapper.unmount()
})

test('shows the second step in place, focused, when the account has two-factor authentication', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  const { wrapper, router } = await mountPage()

  await submitPassword(wrapper)

  expect(router.currentRoute.value.name).toBe('login')
  expect(wrapper.get('h1').text()).toBe('Two-factor authentication')
  expect(wrapper.find('input[type="password"]').exists()).toBe(false)
  const input = wrapper.get('[data-testid="two-factor-step"] input')
  expect(input.attributes('autocomplete')).toBe('one-time-code')
  expect(document.activeElement).toBe(input.element)
  expect(useAuthStore().isAuthenticated).toBe(false)
  wrapper.unmount()
})

test('follows the redirect once the code is accepted', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  const verify = vi.spyOn(authApi, 'verifyTwoFactor').mockResolvedValue(user)
  const { wrapper, router } = await mountPage('/login?redirect=/settings')
  await submitPassword(wrapper)

  await submitCode(wrapper, '123 456')

  expect(verify).toHaveBeenCalledExactlyOnceWith({ code: '123456' })
  expect(router.currentRoute.value.name).toBe('settings')
  expect(useAuthStore().user).toEqual(user)
  wrapper.unmount()
})

test('stays on the second step with the error when the code is refused', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  vi.spyOn(authApi, 'verifyTwoFactor').mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))
  const { wrapper, router } = await mountPage()
  await submitPassword(wrapper)

  await submitCode(wrapper, '000000')

  expect(wrapper.get('[role="alert"]').text()).toContain('This code is not valid')
  expect(wrapper.find('[data-testid="two-factor-step"]').exists()).toBe(true)
  expect(router.currentRoute.value.name).toBe('login')
  wrapper.unmount()
})

test('goes back to the password, emptied, when the server stopped waiting for the code', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  vi.spyOn(authApi, 'verifyTwoFactor').mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_CHALLENGE_EXPIRED'))
  const { wrapper } = await mountPage()
  await submitPassword(wrapper)

  await submitCode(wrapper, '123456')

  expect(wrapper.find('[data-testid="two-factor-step"]').exists()).toBe(false)
  expect(wrapper.get('h1').text()).toBe('Welcome back')
  expect(wrapper.get('[role="alert"]').text()).toBe('The verification took too long. Sign in again.')
  expect((wrapper.get('input[type="email"]').element as HTMLInputElement).value).toBe(user.email)
  expect((wrapper.get('input[type="password"]').element as HTMLInputElement).value).toBe('')
  wrapper.unmount()
})

test('"Back" returns to the password step without an error', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  vi.spyOn(authApi, 'cancelTwoFactor').mockResolvedValue(null)
  const { wrapper } = await mountPage()
  await submitPassword(wrapper)

  const back = wrapper.findAll('button').find((button) => button.text() === 'Back')
  await back?.trigger('click')

  expect(wrapper.get('h1').text()).toBe('Welcome back')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  wrapper.unmount()
})

test('shows wrong credentials on the password step', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(new ApiError(400, 'E_INVALID_CREDENTIALS'))
  const { wrapper } = await mountPage()

  await submitPassword(wrapper)

  expect(wrapper.get('[role="alert"]').text()).toBe('Incorrect email or password.')
  expect(document.activeElement).toBe(wrapper.get('input[type="password"]').element)
  expect(wrapper.find('[data-testid="two-factor-step"]').exists()).toBe(false)
  wrapper.unmount()
})

const purgeAt = '2027-01-11T10:00:00.000Z'
const pendingDeletion = () =>
  toApiError(403, { code: 'E_ACCOUNT_PENDING_DELETION', message: 'pending', purgeAt })

test('offers to cancel the deletion of a deleted account instead of signing in', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletion())
  const { wrapper, router } = await mountPage()

  await submitPassword(wrapper)

  expect(wrapper.find('[data-testid="pending-deletion-step"]').exists()).toBe(true)
  expect(wrapper.text()).toContain('January 11, 2027')
  expect(router.currentRoute.value.name).toBe('login')
  wrapper.unmount()
})

test('enters the app once the deletion is cancelled', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletion())
  vi.spyOn(accountDeletionApi, 'restore').mockResolvedValue({ ...user, twoFactorEnabled: false })
  const { wrapper, router } = await mountPage()
  await submitPassword(wrapper)

  await buttonByText(wrapper, 'Cancel deletion').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(useAuthStore().isAuthenticated).toBe(true)
  wrapper.unmount()
})

test('offers to cancel after the second step too', async () => {
  vi.spyOn(authApi, 'login').mockResolvedValue({ twoFactorRequired: true })
  vi.spyOn(authApi, 'verifyTwoFactor').mockRejectedValue(pendingDeletion())
  const { wrapper } = await mountPage()
  await submitPassword(wrapper)

  await submitCode(wrapper, '123456')

  expect(wrapper.find('[data-testid="pending-deletion-step"]').exists()).toBe(true)
  wrapper.unmount()
})

test('asks for the password again when the offer to cancel expired', async () => {
  vi.spyOn(authApi, 'login').mockRejectedValue(pendingDeletion())
  vi.spyOn(accountDeletionApi, 'restore').mockRejectedValue(new ApiError(401, 'E_ACCOUNT_RESTORE_EXPIRED'))
  const { wrapper } = await mountPage()
  await submitPassword(wrapper)

  await buttonByText(wrapper, 'Cancel deletion').trigger('click')
  await flushPromises()

  expect(wrapper.find('input[type="password"]').exists()).toBe(true)
  expect(wrapper.get('[role="alert"]').text()).toContain('Sign in again to cancel the deletion')
  wrapper.unmount()
})

test('tells that the account was just deleted, with its purge date', async () => {
  const { wrapper } = await mountPage(`/login?deleted=${purgeAt}`)

  expect(wrapper.get('[data-testid="account-deleted-notice"]').text()).toContain('January 11, 2027')
  wrapper.unmount()
})
