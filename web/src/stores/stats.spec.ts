// Loaded first: the test library installs fake-indexeddb before Dexie is imported.
import { startTestLibrary } from '@/test/library'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { syncErrorCodes, type TaskCheck, type TaskChecksResponse } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import type { StatsTransport } from '@/api/stats'
import { useLocalDatabase } from '@/db/session'
import {
  finishTaskChecksRebuild,
  readTaskChecks,
  readTaskChecksState,
  saveTaskChecksPage,
} from '@/db/task_checks'
import { useLibraryStore } from './library'
import { maxTaskCheckCalls, useStatsStore } from './stats'
import { useSyncStore } from './sync'

const recent = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString()
const check = (id: string, daysAgo: number, count = 1): TaskCheck => ({ id, at: recent(daysAgo), count })

function transportOf(...pages: (TaskChecksResponse | Error)[]) {
  const taskChecks = vi.fn<StatsTransport['taskChecks']>(async () => {
    const page = pages.shift()
    if (!page) throw new Error('No more pages')
    if (page instanceof Error) throw page
    return page
  })
  return { taskChecks }
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
}

beforeEach(async () => {
  await startTestLibrary()
  setOnline(true)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

test('first visit: asks for the whole history, stores it and remembers the cursor', async () => {
  const stats = useStatsStore()
  const page = { checks: [check('a', 2, 3)], next_since: recent(2), has_more: false }
  const transport = transportOf(page)

  await stats.load({ transport })

  expect(transport.taskChecks).toHaveBeenCalledTimes(1)
  expect(transport.taskChecks).toHaveBeenCalledWith(null)
  expect(stats.checks).toEqual(page.checks)
  expect(stats.loaded).toBe(true)
  expect(stats.remote).toBe('fresh')
  expect(stats.fetchedAt).not.toBeNull()
  expect(await readTaskChecksState(useLocalDatabase())).toEqual({
    since: page.next_since,
    fetchedAt: stats.fetchedAt,
    rebuiltAt: expect.any(String),
  })
})

test('follows has_more with next_since sent back verbatim, and deduplicates repeated entries', async () => {
  const stats = useStatsStore()
  const [a, b, c] = [check('a', 5), check('b', 4, 2), check('c', 3)]
  const transport = transportOf(
    { checks: [a, b], next_since: '2026-12-06T10:00:00.000+01:00', has_more: true },
    { checks: [b, c], next_since: c.at, has_more: false }
  )

  await stats.load({ transport })

  expect(transport.taskChecks.mock.calls).toEqual([[null], ['2026-12-06T10:00:00.000+01:00']])
  expect(stats.checks.map((row) => row.id).sort()).toEqual(['a', 'b', 'c'])
  expect((await readTaskChecksState(useLocalDatabase())).since).toBe(c.at)
})

test('next visit: shows the cache at once, then asks only from the stored cursor', async () => {
  const cached = check('a', 3)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [cached], next_since: cached.at })
  await finishTaskChecksRebuild(useLocalDatabase(), { at: recent(0.5), gone: [] })
  const stats = useStatsStore()
  let answer: (page: TaskChecksResponse) => void = () => undefined
  const transport = {
    taskChecks: vi.fn<StatsTransport['taskChecks']>(() => new Promise((resolve) => (answer = resolve))),
  }

  const loading = stats.load({ transport })
  await vi.waitFor(() => expect(transport.taskChecks).toHaveBeenCalledWith(cached.at))

  expect(stats.checks).toEqual([cached])
  expect(stats.loaded).toBe(true)
  expect(stats.remote).toBe('fetching')

  const added = check('b', 0, 2)
  answer({ checks: [cached, added], next_since: added.at, has_more: false })
  await loading

  expect(stats.checks.map((row) => row.id).sort()).toEqual(['a', 'b'])
  expect(stats.remote).toBe('fresh')
})

test('a call made while a refresh is running joins it', async () => {
  const stats = useStatsStore()
  const transport = transportOf({ checks: [], next_since: recent(0), has_more: false })

  await Promise.all([stats.load({ transport }), stats.load({ transport })])

  expect(transport.taskChecks).toHaveBeenCalledTimes(1)
})

test('offline: shows the cache without calling the server', async () => {
  const cached = check('a', 3)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [cached], next_since: cached.at })
  setOnline(false)
  const stats = useStatsStore()
  const transport = transportOf()

  await stats.load({ transport })

  expect(transport.taskChecks).not.toHaveBeenCalled()
  expect(stats.checks).toEqual([cached])
  expect(stats.loaded).toBe(true)
  expect(stats.remote).toBe('offline')
  expect(stats.fetchedAt).toBeNull()
})

test('a network failure keeps the cache and counts as offline', async () => {
  const cached = check('a', 3)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [cached], next_since: cached.at })
  const stats = useStatsStore()

  await stats.load({ transport: transportOf(new ApiError(0, 'E_NETWORK')) })

  expect(stats.checks).toEqual([cached])
  expect(stats.remote).toBe('offline')
})

test('a server error keeps the cache and the cursor', async () => {
  const cached = check('a', 3)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [cached], next_since: cached.at })
  const stats = useStatsStore()

  await stats.load({ transport: transportOf(new ApiError(503, 'E_UNKNOWN')) })

  expect(stats.checks).toEqual([cached])
  expect(stats.remote).toBe('error')
  expect(stats.fetchedAt).toBeNull()
  expect((await readTaskChecksState(useLocalDatabase())).since).toBe(cached.at)
})

test('a failure after a first page keeps that page and its cursor', async () => {
  const stats = useStatsStore()
  const first = check('a', 3)
  const transport = transportOf(
    { checks: [first], next_since: first.at, has_more: true },
    new ApiError(429, 'E_TOO_MANY_REQUESTS')
  )

  await stats.load({ transport })

  expect(stats.checks).toEqual([first])
  expect(stats.remote).toBe('error')
  expect((await readTaskChecksState(useLocalDatabase())).since).toBe(first.at)
})

test('a session of another account stops the refresh and lets the sync engine tell', async () => {
  const stats = useStatsStore()
  const syncNow = vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue(null)

  await stats.load({ transport: transportOf(new ApiError(409, syncErrorCodes.sessionUserMismatch)) })

  expect(stats.remote).toBe('session')
  expect(stats.checks).toEqual([])
  expect(syncNow).toHaveBeenCalledTimes(1)
})

test('stops after the call budget without claiming to be up to date, and goes on from the cursor next time', async () => {
  const stats = useStatsStore()
  const cursor = recent(1)
  const more = { checks: [check('a', 2)], next_since: cursor, has_more: true }
  const transport = { taskChecks: vi.fn<StatsTransport['taskChecks']>(async () => more) }

  await stats.load({ transport })

  expect(transport.taskChecks).toHaveBeenCalledTimes(maxTaskCheckCalls)
  expect(stats.checks).toEqual(more.checks)
  expect(stats.remote).toBe('partial')
  expect(stats.fetchedAt).toBeNull()
  expect(await readTaskChecksState(useLocalDatabase())).toMatchObject({ since: cursor, fetchedAt: null })

  const rest = transportOf({ checks: [], next_since: cursor, has_more: false })
  await stats.load({ transport: rest })

  expect(rest.taskChecks).toHaveBeenCalledWith(cursor)
  expect(stats.remote).toBe('fresh')
  expect(stats.fetchedAt).not.toBeNull()
})

test('a refresh cut short keeps the date of the last complete one', async () => {
  const stats = useStatsStore()
  await stats.load({ transport: transportOf({ checks: [], next_since: recent(3), has_more: false }) })
  const complete = stats.fetchedAt
  const more = { checks: [], next_since: recent(1), has_more: true }

  await stats.load({ transport: { taskChecks: vi.fn<StatsTransport['taskChecks']>(async () => more) } })

  expect(stats.remote).toBe('partial')
  expect(stats.fetchedAt).toBe(complete)
  expect((await readTaskChecksState(useLocalDatabase())).fetchedAt).toBe(complete)
})

test('drops cached entries older than the history window', async () => {
  const old = check('old', 400)
  const kept = check('kept', 10)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [old, kept], next_since: kept.at })
  setOnline(false)
  const stats = useStatsStore()

  await stats.load()

  expect(stats.checks).toEqual([kept])
  expect(await readTaskChecks(useLocalDatabase())).toEqual([kept])
})

test('does nothing without a signed-in library', async () => {
  await useLibraryStore().stop()
  const stats = useStatsStore()
  const transport = transportOf()

  await stats.load({ transport })

  expect(transport.taskChecks).not.toHaveBeenCalled()
  expect(stats.loaded).toBe(false)
})

test('forgets everything when the library closes', async () => {
  const stats = useStatsStore()
  await stats.load({
    transport: transportOf({ checks: [check('a', 1)], next_since: recent(1), has_more: false }),
  })

  await useLibraryStore().stop()

  expect(stats.checks).toEqual([])
  expect(stats.loaded).toBe(false)
  expect(stats.remote).toBe('idle')
  expect(stats.fetchedAt).toBeNull()
})

test('a local database failure is told as an error, without throwing', async () => {
  const stats = useStatsStore()
  useLocalDatabase().close()

  await stats.load({ transport: transportOf() })

  expect(stats.loaded).toBe(true)
  expect(stats.remote).toBe('error')
})

/** A transport whose answers are given by the test, one call at a time. */
function heldTransport() {
  const answers: ((page: TaskChecksResponse | Error) => void)[] = []
  const taskChecks = vi.fn<StatsTransport['taskChecks']>(
    () =>
      new Promise((resolve, reject) =>
        answers.push((page) => (page instanceof Error ? reject(page) : resolve(page)))
      )
  )
  return { taskChecks, answer: (page: TaskChecksResponse | Error) => answers.shift()?.(page) }
}

test('a reload asked for during a refresh runs once after it, for what the server got meanwhile', async () => {
  const stats = useStatsStore()
  const transport = heldTransport()
  const first = stats.load({ transport })
  await vi.waitFor(() => expect(transport.taskChecks).toHaveBeenCalledTimes(1))

  const reloads = [stats.reload({ transport }), stats.reload({ transport })]
  transport.answer({ checks: [], next_since: recent(1), has_more: false })
  await first
  await vi.waitFor(() => expect(transport.taskChecks).toHaveBeenCalledTimes(2))
  transport.answer({ checks: [check('late', 0)], next_since: recent(0), has_more: false })
  await Promise.all(reloads)

  expect(transport.taskChecks).toHaveBeenCalledTimes(2)
  expect(stats.checks.map((row) => row.id)).toEqual(['late'])
})

test('a reload with nothing running starts at once', async () => {
  const stats = useStatsStore()
  const transport = transportOf({ checks: [check('a', 1)], next_since: recent(1), has_more: false })

  await stats.reload({ transport })

  expect(stats.remote).toBe('fresh')
})

const otherUserId = '0190c0de-0000-7000-8000-00000000000b'

test('another account does not join the refresh of the previous one', async () => {
  const stats = useStatsStore()
  const library = useLibraryStore()
  const first = heldTransport()
  const previous = stats.load({ transport: first })
  await vi.waitFor(() => expect(first.taskChecks).toHaveBeenCalledTimes(1))

  await library.stop()
  await library.start(otherUserId)
  const mine = check('mine', 1)
  const second = transportOf({ checks: [mine], next_since: mine.at, has_more: false })
  const loading = stats.load({ transport: second })
  first.answer({ checks: [check('theirs', 1)], next_since: recent(1), has_more: false })
  await Promise.all([previous, loading])

  expect(second.taskChecks).toHaveBeenCalledTimes(1)
  expect(stats.loaded).toBe(true)
  expect(stats.remote).toBe('fresh')
  expect(stats.checks).toEqual([mine])
})

test("the end of a previous account's refresh does not let a second one start next to the new one", async () => {
  const stats = useStatsStore()
  const library = useLibraryStore()
  const first = heldTransport()
  const previous = stats.load({ transport: first })
  await vi.waitFor(() => expect(first.taskChecks).toHaveBeenCalledTimes(1))
  await library.stop()
  await library.start(otherUserId)
  const second = heldTransport()
  const loading = stats.load({ transport: second })
  await vi.waitFor(() => expect(second.taskChecks).toHaveBeenCalledTimes(1))

  first.answer(new ApiError(0, 'E_NETWORK'))
  await previous
  const joined = stats.load({ transport: second })
  second.answer({ checks: [], next_since: recent(0), has_more: false })
  await Promise.all([loading, joined])

  expect(second.taskChecks).toHaveBeenCalledTimes(1)
  expect(stats.remote).toBe('fresh')
})

test('a failure answered after the account changed shows nothing of the previous account', async () => {
  const stats = useStatsStore()
  const library = useLibraryStore()
  const theirs = check('theirs', 2)
  await saveTaskChecksPage(useLocalDatabase(), { checks: [theirs], next_since: theirs.at })
  const first = heldTransport()
  const previous = stats.load({ transport: first })
  await vi.waitFor(() => expect(first.taskChecks).toHaveBeenCalledTimes(1))
  const syncNow = vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue(null)

  // The failure is being handled (cache read again) when the account changes.
  first.answer(new ApiError(401, 'E_UNAUTHORIZED'))
  const switched = library.stop().then(() => library.start(otherUserId))
  await Promise.all([previous, switched])

  expect(stats.checks).toEqual([])
  expect(stats.loaded).toBe(false)
  expect(stats.remote).toBe('idle')
  expect(syncNow).not.toHaveBeenCalled()
})

test('reads today again on demand', () => {
  const stats = useStatsStore()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 5))

  stats.refreshToday()

  expect(stats.today).toBe('2027-01-01')
  vi.useRealTimers()
})

/** A cache rebuilt `rebuiltDaysAgo` days ago, holding two notes and an entry of an older server. */
async function cacheRebuilt(rebuiltDaysAgo: number) {
  const db = useLocalDatabase()
  const kept = { ...check('kept', 3), note_id: 'note-1' }
  const purged = { ...check('purged', 2), note_id: 'note-2' }
  const legacy = check('legacy', 4)
  await saveTaskChecksPage(db, { checks: [kept, purged, legacy], next_since: recent(1) })
  await finishTaskChecksRebuild(db, { at: recent(rebuiltDaysAgo), gone: [] })
  return { kept, since: (await readTaskChecksState(db)).since }
}
const shownIds = (rows: readonly TaskCheck[]) => rows.map((row) => row.id).sort()

test('once a day, asks for the whole history again and forgets the checks of a purged note', async () => {
  const { kept } = await cacheRebuilt(2)
  const stats = useStatsStore()
  const transport = transportOf({ checks: [kept], next_since: recent(0), has_more: false })

  await stats.load({ transport })

  expect(transport.taskChecks.mock.calls).toEqual([[null]])
  expect(shownIds(stats.checks)).toEqual(['kept', 'legacy'])
  expect(shownIds(await readTaskChecks(useLocalDatabase()))).toEqual(['kept', 'legacy'])
})

test('within the day, an entry that is not sent again is kept', async () => {
  const { since } = await cacheRebuilt(0.5)
  const stats = useStatsStore()
  const transport = transportOf({ checks: [], next_since: recent(0), has_more: false })

  await stats.load({ transport })

  expect(transport.taskChecks.mock.calls).toEqual([[since]])
  expect(shownIds(stats.checks)).toEqual(['kept', 'legacy', 'purged'])
})

test('a rebuild that fails forgets nothing and starts again on the next visit', async () => {
  const { kept } = await cacheRebuilt(2)
  const stats = useStatsStore()
  const failing = transportOf(
    { checks: [kept], next_since: recent(3), has_more: true },
    new ApiError(503, 'E_UNKNOWN')
  )

  await stats.load({ transport: failing })
  const afterFailure = shownIds(stats.checks)
  const next = transportOf({ checks: [kept], next_since: recent(0), has_more: false })
  await stats.load({ transport: next })

  expect(afterFailure).toEqual(['kept', 'legacy', 'purged'])
  expect(next.taskChecks.mock.calls).toEqual([[null]])
  expect(shownIds(stats.checks)).toEqual(['kept', 'legacy'])
})

test('a rebuild cut short by the call budget forgets nothing', async () => {
  const { kept } = await cacheRebuilt(2)
  const stats = useStatsStore()
  const more = { checks: [kept], next_since: recent(3), has_more: true }

  await stats.load({ transport: { taskChecks: vi.fn<StatsTransport['taskChecks']>(async () => more) } })

  expect(shownIds(stats.checks)).toEqual(['kept', 'legacy', 'purged'])
  expect(stats.remote).toBe('partial')
})
