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
import { useWhatsNewStore } from '@/stores/whats_new'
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

test('opens the news of the versions, without leaving the page', async () => {
  await mountPage()

  await wrapper.get('[data-testid="help-whats-new"]').trigger('click')

  expect(useWhatsNewStore().open).toBe(true)
  expect(router.currentRoute.value.name).toBe('help')
})

test('shows the guide "Plan with your agent", rendered', async () => {
  await mountPage()

  await eventually(() => expect(wrapper.find('#guide [data-testid="help-guide"]').exists()).toBe(true))

  expect(wrapper.get('#guide h2').text()).toBe('Plan with your agent')
  expect(wrapper.get('#guide [data-testid="help-guide"]').html()).toContain('Connect your agent')
})

test('shows the guide on the context of the projects after it, with a link to the rule', async () => {
  await mountPage()

  await eventually(() =>
    expect(wrapper.find('#guide-context [data-testid="help-guide"]').exists()).toBe(true)
  )

  expect(wrapper.findAll('[data-testid="help-guide"]')).toHaveLength(2)
  expect(wrapper.get('#guide-context h2').text()).toBe('One place for the context of your projects')
  expect(wrapper.get('#guide-context [data-testid="help-guide"]').text()).toContain('Session handoff')
})

test('scrolls to the second guide when its link asks for it', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll

  await mountPage('/help#guide-context')

  expect(scroll.mock.contexts[0]).toBe(wrapper.get('#guide-context').element)
})

test('goes to the asked guide again once the guides above it show their text', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll

  await mountPage('/help#guide-context')
  await eventually(() => expect(wrapper.findAll('[data-testid="help-guide"]')).toHaveLength(2))

  // Once when the page opens, then once per guide shown.
  await eventually(() => expect(scroll).toHaveBeenCalledTimes(3))
  const section = wrapper.get('#guide-context').element
  expect(scroll.mock.contexts.every((context) => context === section)).toBe(true)
})

test('stops following the asked guide once the reader scrolls', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  const load = vi.spyOn(guides, 'loadGuide').mockReturnValue(new Promise(() => {}))
  await mountPage('/help#guide-context')
  scroll.mockClear()

  await wrapper.get('[data-testid="help-page"]').trigger('wheel')
  load.mockRestore()
  wrapper.findComponent({ name: 'HelpGuide' }).vm.$emit('shown')
  await flushPromises()

  expect(scroll).not.toHaveBeenCalled()
})

test('a page opened without a guide link never scrolls by itself', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll

  await mountPage()
  await eventually(() => expect(wrapper.findAll('[data-testid="help-guide"]')).toHaveLength(2))

  expect(scroll).not.toHaveBeenCalled()
})

test('scrolls to the guide when the link of the assistant asks for it', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll

  await mountPage('/help#guide')

  expect(scroll).toHaveBeenCalledWith({ block: 'start' })
})

test('a guide that cannot be loaded shows an error with a retry', async () => {
  const load = vi.spyOn(guides, 'loadGuide').mockRejectedValueOnce(new Error('offline'))
  await mountPage()
  await eventually(() => expect(wrapper.find('#guide [role="alert"]').exists()).toBe(true))

  load.mockResolvedValue('# Guide\n\nText of the guide')
  await buttonByText(wrapper, 'Try again').trigger('click')

  await eventually(() =>
    expect(wrapper.get('#guide [data-testid="help-guide"]').text()).toBe('Text of the guide')
  )
})
