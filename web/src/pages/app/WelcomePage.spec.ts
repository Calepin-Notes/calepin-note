import { afterEach, beforeEach, expect, test, vi, type MockInstance } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import { authApi } from '@/api/auth'
import { accountApi } from '@/api/account'
import { useAuthStore } from '@/stores/auth'
import { resetTheme, useTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import WelcomePage from './WelcomePage.vue'

const user: AuthUser = {
  id: 'u1',
  email: 'new@example.test',
  emailVerified: true,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: null,
  themeStepSeen: false,
  plan: 'free',
  createdAt: '2026-12-10T00:00:00.000Z',
}

let update: MockInstance<typeof accountApi.update>

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  vi.spyOn(authApi, 'me').mockResolvedValue(user)
  update = vi
    .spyOn(accountApi, 'update')
    .mockImplementation((input) =>
      Promise.resolve({ ...user, theme: input.theme ?? null, themeStepSeen: input.themeStepSeen === true })
    )
})
afterEach(() => resetTheme())

async function mountPage() {
  const auth = useAuthStore()
  await auth.load()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/welcome', name: 'welcome', component: WelcomePage },
    ],
  })
  await router.push({ name: 'welcome' })
  const wrapper = mount(WelcomePage, { global: { plugins: [testI18n(), router] } })
  await flushPromises()
  return { wrapper, router, auth }
}

const button = (wrapper: Awaited<ReturnType<typeof mountPage>>['wrapper'], name: string) => {
  const found = wrapper.findAll('button').find((candidate) => candidate.text() === name)
  if (!found) throw new Error(`No "${name}" button`)
  return found
}

test('invites to pick a theme, with the picker, "Skip" and "Next"', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('h1').text()).toBe('Make it yours')
  expect(wrapper.text()).toContain('you can change it anytime in the settings')
  expect(wrapper.find('[data-testid="theme-picker"]').exists()).toBe(true)
  expect(wrapper.findAll('button').map((candidate) => candidate.text())).toEqual(['Skip', 'Next'])
})

test('applies a picked theme at once and records it on the account', async () => {
  const { wrapper, auth } = await mountPage()

  await wrapper.get('input[value="solarized"]').setValue(true)
  await flushPromises()

  expect(document.documentElement.dataset.theme).toBe('solarized-light')
  expect(update).toHaveBeenCalledWith({ theme: 'solarized' })
  expect(auth.user?.theme).toBe('solarized')
  expect(auth.user?.themeStepSeen).toBe(false)
})

test('"Next" keeps the choice, marks the step as seen and opens the notes', async () => {
  const { wrapper, router, auth } = await mountPage()
  await wrapper.get('input[value="nord"]').setValue(true)
  await wrapper.get('input[value="dark"]').setValue(true)
  await flushPromises()

  await button(wrapper, 'Next').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(auth.user?.themeStepSeen).toBe(true)
  expect(update).toHaveBeenCalledWith({ themeStepSeen: true })
  expect(useTheme().family.value).toBe('nord')
  expect(useTheme().preference.value).toBe('dark')
})

test('"Skip" goes back to Calepin following the system, and marks the step as seen', async () => {
  const { wrapper, router, auth } = await mountPage()
  await wrapper.get('input[value="gruvbox"]').setValue(true)
  await wrapper.get('input[value="dark"]').setValue(true)
  await flushPromises()

  await button(wrapper, 'Skip').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(useTheme().family.value).toBe('calepin')
  expect(useTheme().preference.value).toBe('system')
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(auth.user?.themeStepSeen).toBe(true)
  expect(auth.user?.theme).toBe('calepin')
})

test('skipping without picking leaves the account without a theme', async () => {
  const { wrapper, auth } = await mountPage()

  await button(wrapper, 'Skip').trigger('click')
  await flushPromises()

  expect(update).toHaveBeenCalledTimes(1)
  expect(update).toHaveBeenCalledWith({ themeStepSeen: true })
  expect(auth.user?.theme).toBeNull()
})

test('finishes offline: the step is seen on this device and recorded later', async () => {
  update.mockRejectedValue(new Error('offline'))
  const { wrapper, router, auth } = await mountPage()

  await button(wrapper, 'Next').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(auth.user?.themeStepSeen).toBe(true)
})
