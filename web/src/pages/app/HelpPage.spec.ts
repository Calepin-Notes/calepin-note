import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Router } from 'vue-router'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import * as guides from '@/onboarding/guides'
import { buttonByText, testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { newAccount, onboardingRouter } from '@/test/onboarding'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import HelpPage from './HelpPage.vue'

let wrapper: VueWrapper
let router: Router
let update: MockInstance<typeof accountApi.update>

async function mountPage(start = '/help') {
  router = await onboardingRouter(start)
  wrapper = mount(HelpPage, { global: { plugins: [...testPlugins(), router] }, attachTo: document.body })
  await flushPromises()
}

beforeEach(async () => {
  await startTestLibrary()
  vi.spyOn(authApi, 'me').mockResolvedValue(newAccount({ onboardingCompleted: true }))
  update = vi.spyOn(accountApi, 'update').mockResolvedValue(newAccount({ onboardingCompleted: true }))
  await useAuthStore().load()
})
afterEach(async () => {
  wrapper.unmount()
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

test('has a title, a way back to the notes and its two actions', async () => {
  await mountPage()

  expect(wrapper.get('h1').text()).toBe('Help')
  expect(wrapper.get('a').attributes('href')).toBe('/')
  expect(wrapper.get('[data-testid="help-relaunch"]').text()).toBe('Relaunch the first-launch assistant')
  expect(wrapper.get('[data-testid="help-restart-tour"]').text()).toBe('Restart the tour')
})

test('relaunching the assistant goes to the notes and opens it, without touching the account', async () => {
  await mountPage()

  await buttonByText(wrapper, 'Relaunch the first-launch assistant').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(useOnboardingStore().open).toBe(true)
  expect(useOnboardingStore().step).toBe('welcome')
  expect(update).not.toHaveBeenCalled()
  expect(useAuthStore().user?.onboardingCompleted).toBe(true)
})

test('restarting the tour goes to the notes and starts it at the first step', async () => {
  await mountPage()

  await buttonByText(wrapper, 'Restart the tour').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('home')
  expect(useTourStore().active).toBe(true)
  expect(useTourStore().index).toBe(0)
})

test('shows the guide "Plan with your agent", rendered', async () => {
  await mountPage()

  await eventually(() => expect(wrapper.find('[data-testid="help-guide"]').exists()).toBe(true))

  expect(wrapper.get('#guide h2').text()).toBe('Plan with your agent')
  expect(wrapper.get('[data-testid="help-guide"]').html()).toContain('Connect your agent')
})

test('scrolls to the guide when the link of the assistant asks for it', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll

  await mountPage('/help#guide')

  expect(scroll).toHaveBeenCalledWith({ block: 'start' })
})

test('a guide that cannot be loaded shows an error with a retry', async () => {
  const load = vi.spyOn(guides, 'loadAgentGuide').mockRejectedValueOnce(new Error('offline'))
  await mountPage()
  await eventually(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))

  load.mockResolvedValue('# Guide\n\nText of the guide')
  await buttonByText(wrapper, 'Try again').trigger('click')

  await eventually(() => expect(wrapper.get('[data-testid="help-guide"]').text()).toBe('Text of the guide'))
})
