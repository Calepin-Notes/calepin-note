// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Plugin } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { brand } from '@calepin/shared/brand'
import { ApiError } from '@/api/errors'
import { sharesApi } from '@/api/shares'
import { i18n, setLocale } from '@/i18n'
import { testI18n } from '@/test/i18n'
import { loadMath } from '@/markdown/math'
import SharedNotePage from './SharedNotePage.vue'
// The body is loaded on demand: loaded here before the first test, which
// would pay for it within its own wait on a busy machine (issue #406).
import '@/components/share/SharedNoteBody.vue'

await loadMath()

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const note = { title: 'Trip plan', body: '## Day one\n\n- [ ] pack', updated_at: '2026-12-10T10:30:00.000Z' }
let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.restoreAllMocks()
  // No Pinia at all: the page must not need a store.
  setActivePinia(undefined)
  document.title = 'App'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

async function mountPage(path = `/s/${slug}`, plugin: Plugin = testI18n()): Promise<VueWrapper> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/s/:slug', component: SharedNotePage }],
  })
  await router.push(path)
  wrapper = mount(
    { template: '<RouterView />' },
    { global: { plugins: [plugin, router] }, attachTo: document.body }
  )
  await flushPromises()
  return wrapper
}

const page = (mounted: VueWrapper) => mounted.get('[data-testid="shared-note-page"]')

test('shows the title, the date and the rendered body of the shared note', async () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)

  const mounted = await mountPage()
  await vi.waitFor(() => expect(mounted.find('[data-testid="shared-note-body"] h2').exists()).toBe(true))

  expect(fetchNote).toHaveBeenCalledWith(slug)
  expect(page(mounted).attributes('data-state')).toBe('ready')
  expect(mounted.get('h1').text()).toBe('Trip plan')
  expect(mounted.get('time').attributes('datetime')).toBe(note.updated_at)
  expect(mounted.get('time').text()).toContain('Last updated on')
  expect(mounted.get('[data-testid="shared-note-body"] h2').text()).toBe('Day one')
  expect(mounted.get<HTMLInputElement>('input[type="checkbox"]').element.disabled).toBe(true)
})

test('needs no store and names the document after the note, hidden from search engines', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)

  await mountPage()

  expect(getActivePinia()).toBeUndefined()
  expect(document.title).toBe(`Trip plan · ${brand.name}`)
  expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
    'noindex, nofollow'
  )
})

test('puts the head back when the page is left', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)
  const mounted = await mountPage()

  mounted.unmount()
  wrapper = null

  expect(document.title).toBe('App')
  expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
})

test('shows the brand in the footer and the language switcher', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)

  const mounted = await mountPage()

  expect(mounted.get('footer').text()).toContain(`Shared with ${brand.name}`)
  expect(mounted.get('footer img').attributes('alt')).toBe(brand.name)
  expect(mounted.find('footer select').exists()).toBe(true)
})

test('leads to the site from the footer, in the language of the page', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)
  setLocale('en')
  const mounted = await mountPage(`/s/${slug}`, i18n)
  const link = mounted.get('footer a')
  const english = link.attributes('href')

  await mounted.get('footer select').setValue('fr')
  const french = link.attributes('href')
  setLocale('en')

  expect(link.text()).toContain(brand.name)
  expect(english).toBe(`https://${brand.domain}/`)
  expect(french).toBe(`https://${brand.domain}/fr/`)
})

test('follows the language chosen by the visitor', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)
  setLocale('en')
  // The app's own i18n instance: the one the language switcher changes.
  const mounted = await mountPage(`/s/${slug}`, i18n)

  await mounted.get('footer select').setValue('fr')
  const french = mounted.get('time').text()
  const documentLanguage = document.documentElement.lang
  setLocale('en')

  expect(french).toContain('Dernière mise à jour')
  expect(documentLanguage).toBe('fr')
})

test('falls back to "Untitled" and says when the note is empty', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockResolvedValue({ ...note, title: '  ', body: '\n' })

  const mounted = await mountPage()

  expect(mounted.get('h1').text()).toBe('Untitled')
  expect(mounted.text()).toContain('This note is empty.')
  expect(mounted.find('[data-testid="shared-note-body"]').exists()).toBe(false)
})

test('says the note is loading until the server answers', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockReturnValue(new Promise(() => undefined))

  const mounted = await mountPage()

  expect(page(mounted).attributes('data-state')).toBe('loading')
  expect(mounted.get('[role="status"]').text()).toBe('Loading the note…')
})

test('shows a friendly page for an unknown or revoked link', async () => {
  vi.spyOn(sharesApi, 'publicNote').mockRejectedValue(new ApiError(404, 'E_SHARED_NOTE_NOT_FOUND'))

  const mounted = await mountPage()

  expect(mounted.get('[data-testid="shared-note-notFound"] h1').text()).toBe(
    'This link does not exist or is no longer shared'
  )
  expect(mounted.find('[data-testid="shared-note-notFound"] button').exists()).toBe(false)
  expect(document.title).toBe(`This link does not exist or is no longer shared · ${brand.name}`)
})

test('a malformed slug is the same page, without asking the server', async () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockResolvedValue(note)

  const mounted = await mountPage('/s/not-a-slug')

  expect(mounted.find('[data-testid="shared-note-notFound"]').exists()).toBe(true)
  expect(fetchNote).not.toHaveBeenCalled()
})

test('offers to try again after a network error', async () => {
  const fetchNote = vi.spyOn(sharesApi, 'publicNote').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const mounted = await mountPage()
  expect(mounted.get('[data-testid="shared-note-network"] h1').text()).toBe('The note could not be loaded')
  fetchNote.mockResolvedValue(note)

  await mounted.get('[data-testid="shared-note-network"] button').trigger('click')
  await flushPromises()

  expect(mounted.get('h1').text()).toBe('Trip plan')
})
