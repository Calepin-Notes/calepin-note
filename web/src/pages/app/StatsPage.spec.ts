// Loaded first: the test library installs fake-indexeddb before Dexie is imported.
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { TaskChecksResponse } from '@calepin/shared'
import { useLocalDatabase } from '@/db/session'
import { markTaskChecksFetched, saveTaskChecksPage } from '@/db/task_checks'
import { eventually } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import StatsPage from './StatsPage.vue'

let inboxId: string
let wrapper: VueWrapper | null = null
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
}

function answer(status: number, body: unknown) {
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const page = (checks: TaskChecksResponse['checks']): TaskChecksResponse => ({
  checks,
  next_since: daysAgo(0),
  has_more: false,
})

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  setOnline(false)
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await cleanUpLibraryTest()
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: StatsPage },
    ],
  })
  await router.push({ name: 'stats' })
  const mounted = mount(StatsPage, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  wrapper = mounted
  await eventually(() => expect(mounted.find('[data-testid="stats-summary"]').exists()).toBe(true))
  return { wrapper: mounted, router }
}

const stat = (name: string) => wrapper?.get(`[data-stat="${name}"] [data-testid="stat-value"]`).text()
const notice = () => wrapper?.get('[data-testid="stats-notice"]')

test('shows its title, the four figures and the heatmap', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('h1').text()).toBe('Activity')
  expect(wrapper.get('h2').text()).toBe('Last 52 weeks')
  expect(wrapper.findAll('[data-testid="stat-tile"]').map((tile) => tile.text())).toEqual([
    '0Notes created',
    '0Tasks checked',
    '0 daysCurrent streak',
    '0 daysLongest streak',
  ])
  expect(wrapper.find('[data-testid="activity-heatmap"]').exists()).toBe(true)
})

test('an empty account gets a friendly word and the grid all the same', async () => {
  const { wrapper } = await mountPage()

  expect(wrapper.get('[data-testid="stats-empty"]').text()).toContain('No activity yet')
  expect(wrapper.findAll('td[data-day]').length).toBeGreaterThan(350)
})

test('leads back to the notes', async () => {
  const { wrapper, router } = await mountPage()

  const back = wrapper.get('a')
  await back.trigger('click')
  await flushPromises()

  expect(back.text()).toBe('Back to notes')
  expect(router.currentRoute.value.name).toBe('home')
})

test('offline with nothing cached: notes are counted and the tasks ask for a connection once', async () => {
  await useNotesStore().create(inboxId)

  await mountPage()

  await eventually(() => expect(stat('notes')).toBe('1'))
  expect(stat('tasks')).toBe('0')
  expect(stat('current-streak')).toBe('1 day')
  expect(notice()?.attributes('role')).toBe('status')
  expect(notice()?.text()).toContain('connect once to load them')
  expect(wrapper?.find('[data-testid="stats-empty"]').exists()).toBe(false)
})

test('offline with a cache: cached figures and a discreet last-updated line', async () => {
  const db = useLocalDatabase()
  await saveTaskChecksPage(db, { checks: [{ id: 'a', at: daysAgo(0), count: 3 }], next_since: daysAgo(0) })
  await markTaskChecksFetched(db, '2026-12-09T10:00:00.000Z')

  await mountPage()

  expect(stat('tasks')).toBe('3')
  expect(notice()?.element.tagName).toBe('P')
  expect(notice()?.text()).toMatch(/^Offline\. Tasks checked last updated Dec 9, 2026, /)
})

test('online: loads the tasks checked and says when', async () => {
  setOnline(true)
  const fetch = answer(
    200,
    page([
      { id: 'a', at: daysAgo(0), count: 2 },
      { id: 'b', at: daysAgo(1), count: 1 },
    ])
  )

  await mountPage()

  await eventually(() => expect(stat('tasks')).toBe('3'))
  expect(stat('current-streak')).toBe('2 days')
  expect(stat('longest-streak')).toBe('2 days')
  expect(notice()?.text()).toMatch(/^Tasks checked updated /)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a server error keeps the cache and says so in one discreet line', async () => {
  const db = useLocalDatabase()
  await saveTaskChecksPage(db, { checks: [{ id: 'a', at: daysAgo(0), count: 3 }], next_since: daysAgo(0) })
  await markTaskChecksFetched(db, '2026-12-09T10:00:00.000Z')
  setOnline(true)
  answer(429, { code: 'E_TOO_MANY_REQUESTS', message: 'x' })

  await mountPage()

  await eventually(() =>
    expect(notice()?.text()).toMatch(/^Tasks checked could not be refreshed\. Last updated Dec 9/)
  )
  expect(stat('tasks')).toBe('3')
  expect(wrapper?.findAll('[role="alert"]')).toHaveLength(0)
})

test('the switch colours the grid with one series', async () => {
  await useNotesStore().create(inboxId)
  const { wrapper } = await mountPage()
  await eventually(() => expect(stat('notes')).toBe('1'))
  const active = () => wrapper.findAll('td[data-level="4"]').length

  expect(wrapper.findAll('input[type="radio"]').map((radio) => radio.attributes('value'))).toEqual([
    'all',
    'notes',
    'tasks',
  ])
  expect(active()).toBe(1)

  await wrapper.get('input[value="tasks"]').setValue()

  expect(active()).toBe(0)
})
