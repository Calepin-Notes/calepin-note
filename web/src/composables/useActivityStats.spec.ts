// Loaded first: the test library installs fake-indexeddb before Dexie is imported.
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { localDayKey, shiftDay } from '@calepin/shared'
import { useLocalDatabase } from '@/db/session'
import { saveTaskChecksPage } from '@/db/task_checks'
import { eventually } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import { useStatsStore } from '@/stores/stats'
import { useActivityStats } from './useActivityStats'

let inboxId: string
const todayKey = () => localDayKey(new Date())
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  // Offline: the cache alone, no request.
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await cleanUpLibraryTest()
})

async function setup() {
  const { result } = withSetup(() => useActivityStats())
  await eventually(() => expect(result.loading.value).toBe(false))
  return result
}

test('is loading until the cache was read, then empty for a new account', async () => {
  const { result } = withSetup(() => useActivityStats())
  expect(result.loading.value).toBe(true)

  await eventually(() => expect(result.loading.value).toBe(false))

  expect(result.isEmpty.value).toBe(true)
  expect(result.stats.value.weeks).toHaveLength(52)
  expect(result.stats.value.streaks).toEqual({ current: 0, longest: 0 })
  expect(result.today.value).toBe(todayKey())
})

test('counts the notes created on this device, the ones in the trash included', async () => {
  const notes = useNotesStore()
  await notes.create(inboxId)
  await notes.trash([(await notes.create(inboxId)).id])

  const result = await setup()

  await eventually(() => expect(result.stats.value.notesCreated).toBe(2))
  expect(result.isEmpty.value).toBe(false)
  expect(result.stats.value.streaks.current).toBe(1)
})

test('leaves out the notes deleted for good', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.trash([note.id])
  await notes.deleteForever([note.id])

  const result = await setup()

  await flushPromises()
  expect(result.stats.value.notesCreated).toBe(0)
})

test('adds the cached tasks checked and joins both series in the streaks', async () => {
  await useNotesStore().create(inboxId)
  await saveTaskChecksPage(useLocalDatabase(), {
    checks: [
      { id: 'a', at: daysAgo(1), count: 2 },
      { id: 'b', at: daysAgo(2), count: 1 },
    ],
    next_since: daysAgo(1),
  })

  const result = await setup()

  await eventually(() => expect(result.stats.value.notesCreated).toBe(1))
  expect(result.stats.value.tasksChecked).toBe(3)
  expect(result.stats.value.streaks).toEqual({ current: 3, longest: 3 })
  const days = result.stats.value.weeks.flat()
  expect(days.find((day) => day.day === shiftDay(todayKey(), -1))).toMatchObject({ notes: 0, tasks: 2 })
})

test('offline with nothing fetched yet asks for a connection', async () => {
  const result = await setup()

  expect(result.notice.value).toEqual({ key: 'needsConnection', tone: 'prominent' })
  expect(result.fetchedAt.value).toBeNull()
})

test('online: refreshes once on mount and says when it was updated', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.fn(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          checks: [{ id: 'a', at: daysAgo(0), count: 4 }],
          next_since: daysAgo(0),
          has_more: false,
        })
      )
    )
  )
  vi.stubGlobal('fetch', fetch)

  const result = await setup()

  await eventually(() => expect(result.notice.value).toEqual({ key: 'updated', tone: 'discreet' }))
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(result.stats.value.tasksChecked).toBe(4)
  expect(result.fetchedAt.value).not.toBeNull()
  vi.unstubAllGlobals()
})

test('a failed refresh keeps the cached figures and is told discreetly', async () => {
  await saveTaskChecksPage(useLocalDatabase(), {
    checks: [{ id: 'a', at: daysAgo(0), count: 2 }],
    next_since: daysAgo(0),
  })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ code: 'E_UNKNOWN', message: 'x' }), { status: 503 }))
    )
  )

  const result = await setup()

  await eventually(() => expect(result.notice.value).toEqual({ key: 'failedNoCache', tone: 'discreet' }))
  expect(result.stats.value.tasksChecked).toBe(2)
  vi.unstubAllGlobals()
})

test('reads today again when the page becomes visible, and no longer once unmounted', async () => {
  const { result, wrapper } = withSetup(() => useActivityStats())
  await eventually(() => expect(result.loading.value).toBe(false))
  const store = useStatsStore()
  const visibility = vi.spyOn(document, 'visibilityState', 'get')

  // Hidden: nothing to draw, the day is left alone.
  store.today = '2020-01-01'
  visibility.mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(result.today.value).toBe('2020-01-01')

  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(result.today.value).toBe(todayKey())
  expect(result.stats.value.weeks.flat().some((day) => day.day === todayKey() && !day.future)).toBe(true)

  wrapper.unmount()
  store.today = '2020-01-01'
  document.dispatchEvent(new Event('visibilitychange'))
  expect(store.today).toBe('2020-01-01')
})

/** Fake clock for the day and its timer only: the database keeps its own. */
function clockAt(...date: [number, number, number, number, number, number]) {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(...date))
}

// Regression (issue #127): a page left on screen kept yesterday's grid and streak.
test('the page left on screen turns to the new day at local midnight, night after night', async () => {
  const { result, wrapper } = withSetup(() => useActivityStats())
  await eventually(() => expect(result.loading.value).toBe(false))
  wrapper.unmount()
  clockAt(2026, 11, 31, 23, 59, 50)
  const night = withSetup(() => useActivityStats())
  expect(night.result.today.value).toBe('2026-12-31')

  vi.advanceTimersByTime(9_000)
  expect(night.result.today.value).toBe('2026-12-31')
  vi.advanceTimersByTime(1_000)
  expect(night.result.today.value).toBe('2027-01-01')
  expect(night.result.stats.value.weeks.flat().some((day) => day.day === '2027-01-01' && !day.future)).toBe(
    true
  )
  vi.advanceTimersByTime(24 * 3_600_000)
  expect(night.result.today.value).toBe('2027-01-02')

  night.wrapper.unmount()
  vi.advanceTimersByTime(24 * 3_600_000)
  expect(useStatsStore().today).toBe('2027-01-02')
  vi.useRealTimers()
})

// Issue #127: the tasks are counted by the server, from the notes it receives.
test('refreshes when a sync changed the notes, not for a change still on the device', async () => {
  const note = await useNotesStore().create(inboxId)
  const reload = vi.spyOn(useStatsStore(), 'reload').mockResolvedValue()
  await setup()

  await useNotesStore().update(note.id, { title: 'Still here only' })
  await flushPromises()
  expect(reload).not.toHaveBeenCalled()

  // What an accepted push or a pull writes.
  await useLocalDatabase().notes.update(note.id, { sync_seq: 42 })
  await eventually(() => expect(reload).toHaveBeenCalledTimes(1))
})
