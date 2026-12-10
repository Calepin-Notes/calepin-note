import { ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { localDayKey, type DayKey, type TaskCheck } from '@calepin/shared'
import { statsTransportFor, type StatsTransport } from '@/api/stats'
import type { LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import {
  markTaskChecksFetched,
  pruneTaskChecks,
  readTaskChecks,
  readTaskChecksState,
  saveTaskChecksPage,
} from '@/db/task_checks'
import { classifyStatsError, taskChecksCutoff, type TaskChecksRemote } from '@/helpers/activity_stats'
import { useLibraryStore } from './library'
import { useSyncStore } from './sync'

/**
 * Calls of one refresh at most (the server allows 30 a minute per account):
 * a longer history goes on from the stored cursor on the next visit.
 */
export const maxTaskCheckCalls = 10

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

  /**
   * Asks the server page after page from the stored cursor, storing each
   * answer with its `next_since` (sent back verbatim) until `has_more` is false.
   */
  async function fetchPages(db: LocalDatabase, transport: StatsTransport, cursor: string | null) {
    let since = cursor
    // One call after the other: each needs the cursor of the previous answer.
    for (let call = 0; call < maxTaskCheckCalls; call += 1) {
      const page = await transport.taskChecks(since)
      await saveTaskChecksPage(db, page)
      if (!page.has_more) return
      since = page.next_since
    }
  }

  async function refresh(db: LocalDatabase, transport: StatsTransport, cursor: string | null) {
    remote.value = 'fetching'
    await fetchPages(db, transport, cursor)
    const now = new Date()
    await markTaskChecksFetched(db, now.toISOString())
    return { rows: await readTaskChecks(db), at: now.toISOString() }
  }

  async function run(userId: string, transport: StatsTransport): Promise<void> {
    const db = useLocalDatabase()
    /** Signing out (or in as someone else) meanwhile: the result is not theirs. */
    const isCurrent = () => library.userId === userId
    try {
      await pruneTaskChecks(db, taskChecksCutoff(new Date()))
      const [state, cached] = await Promise.all([readTaskChecksState(db), readTaskChecks(db)])
      if (!isCurrent()) return
      checks.value = cached
      fetchedAt.value = state.fetchedAt
      loaded.value = true
      if (!navigator.onLine) return void (remote.value = 'offline')
      const fresh = await refresh(db, transport, state.since)
      if (!isCurrent()) return
      checks.value = fresh.rows
      fetchedAt.value = fresh.at
      remote.value = 'fresh'
    } catch (error) {
      if (!isCurrent()) return
      // The pages stored before the failure are kept and shown.
      checks.value = await readTaskChecks(db).catch(() => checks.value)
      loaded.value = true
      remote.value = classifyStatsError(error)
      // An expired session or another account: the sync engine finds out and offers to sign in again.
      if (remote.value === 'session') void sync.syncNow()
    }
  }

  /**
   * Shows the cache, then refreshes it once (a call made while one is
   * running joins it). Never rejects: failures are told by `remote`.
   */
  function load(overrides: StatsLoadOverrides = {}): Promise<void> {
    const userId = library.userId
    if (!userId) return Promise.resolve()
    today.value = localDayKey(new Date())
    running ??= run(userId, overrides.transport ?? statsTransportFor(userId)).finally(() => {
      running = null
    })
    return running
  }

  // Another account (or none): nothing of the previous one stays in memory.
  watch(
    () => library.userId,
    () => {
      checks.value = []
      loaded.value = false
      remote.value = 'idle'
      fetchedAt.value = null
    }
  )

  return { checks, loaded, remote, fetchedAt, today, load }
})
