import { ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { localDayKey, type DayKey, type TaskCheck, type Uuid } from '@calepin/shared'
import { statsTransportFor, type StatsTransport } from '@/api/stats'
import type { LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import {
  finishTaskChecksRebuild,
  markTaskChecksFetched,
  pruneTaskChecks,
  readTaskChecks,
  readTaskChecksState,
  saveTaskChecksPage,
  type TaskChecksCacheState,
} from '@/db/task_checks'
import {
  classifyStatsError,
  goneTaskChecks,
  isTaskChecksRebuildDue,
  taskChecksCutoff,
  type TaskChecksRemote,
} from '@/helpers/activity_stats'
import { useLibraryStore } from './library'
import { useSyncStore } from './sync'

/**
 * Calls of one refresh at most (the server allows 30 a minute per account):
 * a longer history goes on from the stored cursor on the next visit.
 */
export const maxTaskCheckCalls = 10

/** What the device has before a refresh. */
interface StoredTaskChecks {
  state: TaskChecksCacheState
  cached: readonly TaskCheck[]
}

interface FetchedPages {
  /** The end was reached within the call budget. */
  complete: boolean
  received: ReadonlySet<Uuid>
}

export interface StatsLoadOverrides {
  transport?: StatsTransport
}

/**
 * Tasks checked, for the activity statistics (SPEC §8.4): shown from the
 * local cache at once, then brought up to date with the server when the
 * device is online, one fetch loop per `load` (no polling). Notes created
 * are counted from the library, not here.
 */
export const useStatsStore = defineStore('stats', () => {
  const library = useLibraryStore()
  const sync = useSyncStore()
  const checks = shallowRef<TaskCheck[]>([])
  /** The cache was read: what is shown is what the device has. */
  const loaded = ref(false)
  const remote = ref<TaskChecksRemote>('idle')
  /** When the cache was last brought up to date, `null` if never. */
  const fetchedAt = ref<string | null>(null)
  const today = ref<DayKey>(localDayKey(new Date()))
  let running: Promise<void> | null = null
  /** A refresh asked for while one was running, to start after it. */
  let waiting: Promise<void> | null = null
  /** Counts the account changes: a run started before one shows nothing after it. */
  let session = 0

  /**
   * Asks the server page after page from the stored cursor, storing each
   * answer with its `next_since` (sent back verbatim) until `has_more` is
   * false or the call budget is spent.
   */
  async function fetchPages(
    db: LocalDatabase,
    transport: StatsTransport,
    cursor: string | null
  ): Promise<FetchedPages> {
    let since = cursor
    const received = new Set<Uuid>()
    // One call after the other: each needs the cursor of the previous answer.
    for (let call = 0; call < maxTaskCheckCalls; call += 1) {
      const page = await transport.taskChecks(since)
      await saveTaskChecksPage(db, page)
      for (const check of page.checks) received.add(check.id)
      if (!page.has_more) return { complete: true, received }
      since = page.next_since
    }
    return { complete: false, received }
  }

  /**
   * Brings the cache up to date: from the stored cursor, or once a day from
   * the start, which also drops what the server no longer has. A rebuild cut
   * short by the call budget proves nothing is gone; it counts all the same,
   * or a very long history would start again at each visit without ending.
   */
  async function refresh(db: LocalDatabase, transport: StatsTransport, { state, cached }: StoredTaskChecks) {
    remote.value = 'fetching'
    const now = new Date()
    const rebuild = isTaskChecksRebuildDue(state.rebuiltAt, now)
    const { complete, received } = await fetchPages(db, transport, rebuild ? null : state.since)
    if (rebuild) {
      const gone = complete ? goneTaskChecks(cached, received) : []
      await finishTaskChecksRebuild(db, { at: now.toISOString(), gone })
    }
    // Cut short by the call budget: the cache is not up to date, and is not dated as if it were.
    const at = complete ? new Date().toISOString() : null
    if (at) await markTaskChecksFetched(db, at)
    return { rows: await readTaskChecks(db), at }
  }

  /** What is shown after a failure: the pages stored before it are kept. */
  async function showFailure(db: LocalDatabase, error: unknown, isCurrent: () => boolean) {
    const stored = await readTaskChecks(db).catch(() => null)
    // The account may have changed while the cache was read.
    if (!isCurrent()) return
    if (stored) checks.value = stored
    loaded.value = true
    remote.value = classifyStatsError(error)
    // An expired session or another account: the sync engine finds out and offers to sign in again.
    if (remote.value === 'session') void sync.syncNow()
  }

  async function run(userId: string, transport: StatsTransport): Promise<void> {
    const db = useLocalDatabase()
    /** Signing out (or in as someone else) meanwhile: the result is not theirs. */
    const started = session
    const isCurrent = () => session === started && library.userId === userId
    try {
      await pruneTaskChecks(db, taskChecksCutoff(new Date()))
      const [state, cached] = await Promise.all([readTaskChecksState(db), readTaskChecks(db)])
      if (!isCurrent()) return
      checks.value = cached
      fetchedAt.value = state.fetchedAt
      loaded.value = true
      if (!navigator.onLine) return void (remote.value = 'offline')
      const fresh = await refresh(db, transport, { state, cached })
      if (!isCurrent()) return
      checks.value = fresh.rows
      fetchedAt.value = fresh.at ?? fetchedAt.value
      remote.value = fresh.at ? 'fresh' : 'partial'
    } catch (error) {
      if (isCurrent()) await showFailure(db, error, isCurrent)
    }
  }

  /** The local day may have changed since the last look (a tab left open overnight). */
  function refreshToday(): void {
    today.value = localDayKey(new Date())
  }

  /**
   * Shows the cache, then refreshes it once (a call made while one is
   * running for the same account joins it). Never rejects: failures are
   * told by `remote`.
   */
  function load(overrides: StatsLoadOverrides = {}): Promise<void> {
    const userId = library.userId
    if (!userId) return Promise.resolve()
    refreshToday()
    if (running) return running
    const task = run(userId, overrides.transport ?? statsTransportFor(userId)).finally(() => {
      // A run of a previous account must not clear the one that replaced it.
      if (running === task) running = null
    })
    running = task
    return task
  }

  /**
   * Refreshes again for changes the server has just received: a refresh
   * already running may have asked before them, so it is waited for. Calls
   * made while one waits share it.
   */
  function reload(overrides: StatsLoadOverrides = {}): Promise<void> {
    if (!running) return load(overrides)
    waiting ??= running.then(() => {
      waiting = null
      return load(overrides)
    })
    return waiting
  }

  // Another account (or none): nothing of the previous one stays in memory.
  watch(
    () => library.userId,
    () => {
      // A refresh still running is the previous account's: the next `load` starts its own.
      session += 1
      running = null
      waiting = null
      checks.value = []
      loaded.value = false
      remote.value = 'idle'
      fetchedAt.value = null
    }
  )

  return { checks, loaded, remote, fetchedAt, today, load, reload, refreshToday }
})
