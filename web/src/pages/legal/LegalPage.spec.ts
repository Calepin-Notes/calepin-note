// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Plugin } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { brand } from '@calepin/shared/brand'
import { i18n, setLocale } from '@/i18n'
import { testI18n } from '@/test/i18n'
import LegalPage from './LegalPage.vue'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(() => {
  // No Pinia at all: a signed-out visitor has no store.
  setActivePinia(undefined)
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

async function mountPage(path: string, plugin: Plugin = testI18n()): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      { path: '/legal/:page', component: LegalPage },
    ],
  })
  await router.push(path)
  wrapper = mount(
    { template: '<RouterView />' },
    { global: { plugins: [plugin, router] }, attachTo: document.body }
  )
  await vi.waitFor(() =>
    expect(wrapper?.get('[data-testid="legal-page"]').attributes('data-state')).not.toBe('loading')
  )
  await flushPromises()
  return wrapper
}

const page = (mounted: VueWrapper) => mounted.get('[data-testid="legal-page"]')

test('renders the privacy policy with its title and the brand filled in', async () => {
  const mounted = await mountPage('/legal/privacy')
  await vi.waitFor(() => expect(mounted.find('h1').exists()).toBe(true))

  expect(page(mounted).attributes('data-state')).toBe('ready')
  expect(mounted.get('h1').text()).toBe('Privacy policy')
  expect(mounted.text()).toContain('30 days')
  expect(mounted.text()).not.toContain('{{')
  expect(getActivePinia()).toBeUndefined()
})

test('says that the content is provisional', async () => {
  const mounted = await mountPage('/legal/terms')

  expect(mounted.get('[data-testid="legal-provisional"]').text()).toBe(
    'Provisional content: this page will be completed before the service opens.'
  )
})

test('fills the product name in the legal notice', async () => {
  const mounted = await mountPage('/legal/notice')
  await vi.waitFor(() => expect(mounted.find('h1').exists()).toBe(true))

  expect(mounted.get('article').text()).toContain(brand.name)
  expect(mounted.get('article').attributes('lang')).toBe('en')
})

test('shows a not-found state for an unknown page', async () => {
  const mounted = await mountPage('/legal/cookies')

  expect(page(mounted).attributes('data-state')).toBe('notFound')
  expect(mounted.get('[data-testid="legal-notFound"] h1').text()).toBe('This page does not exist')
  expect(mounted.find('[data-testid="legal-provisional"]').exists()).toBe(false)
})

test('links to every legal page and back to the app', async () => {
  const mounted = await mountPage('/legal/terms')

  expect(mounted.get('footer nav').findAll('a')).toHaveLength(3)
  expect(mounted.get('header a').attributes('href')).toBe('/')
})

test('follows the language chosen by the visitor', async () => {
  setLocale('en')
  const mounted = await mountPage('/legal/terms', i18n)

  await mounted.get('footer select').setValue('fr')
  await vi.waitFor(() => expect(mounted.find('h1').text()).toBe("Conditions d'utilisation"))
  const documentLanguage = document.documentElement.lang
  setLocale('en')

  expect(documentLanguage).toBe('fr')
})
