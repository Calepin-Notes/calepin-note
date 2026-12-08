import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { liveQuery, type Subscription } from 'dexie'
import { formatDayStamp } from '@calepin/shared'
import { syncTransportFor } from '@/api/sync'
import type { ConflictEntry, LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import { i18n } from '@/i18n'
import { syncStateOf, unresolvedConflicts, type SyncState } from '@/helpers/sync_status'
import { SyncEngine, type CycleOutcome, type SyncEngineOptions, type SyncStatus } from '@/sync/engine'
import { hasCompletedInitialPull } from '@/sync/local_store'
import type { RejectionLog } from '@/sync/push_results'

export type { SyncState }
export type SyncErrorReason = 'auth' | 'server'

const idleStatus: SyncStatus = { syncing: false, problem: null, lastSyncedAt: null }

/**
 * Localized title of a conflict copy: « Titre (conflit du JJ/MM/AAAA) »
 * (SPEC §6). Kept here: it reads the global i18n instance.
 */
function conflictCopyTitle(title: string, now: string): string {
  const { t } = i18n.global
  return t('notes.conflict.copyTitle', { title: title.trim() || t('notes.list.untitled'), date: formatDayStamp(now) })
}

/**
 * Rejected mutations are logged with ids and reason only (SPEC §9: never
 * note content); there is no client log sink besides the console.
 */
function logRejection(rejection: RejectionLog): void {
  // eslint-disable-next-line no-console -- sync rejections must be visible to developers, without content
  console.warn('sync: mutation rejected', rejection)
}

/**
 * Sync status for the UI (indicator, conflict badge, banner and filter)
 * and lifecycle of the sync engine, tied to the signed-in session.
 */
export const useSyncStore = defineStore('sync', () => {
  const status = ref<SyncStatus>(idleStatus)
  const pendingCount = ref(0)
  /** Unresolved conflicts whose copy still exists. */
  const conflicts = shallowRef<ConflictEntry[]>([])
  let engine: SyncEngine | null = null
  let db: LocalDatabase | null = null
  let subscriptions: Subscription[] = []
  let initialSync: Promise<void> = Promise.resolve()

  const state = computed<SyncState>(() => syncStateOf(status.value.problem, pendingCount.value))
  const errorReason = computed<SyncErrorReason | null>(() => {
    const { problem } = status.value
    return problem === 'auth' || problem === 'server' ? problem : null
  })
  const syncing = computed(() => status.value.syncing)
  const lastSyncedAt = computed(() => status.value.lastSyncedAt)
  const conflictCount = computed(() => conflicts.value.length)
  /** Copy note id → conflict (badge in the list, banner in the note). */
  const conflictByCopyId = computed(() => new Map(conflicts.value.map((entry) => [entry.copy_id, entry])))

  function watchLocalState(opened: LocalDatabase): void {
    subscriptions = [
      liveQuery(async () => (await opened.outbox.orderBy('[entity+id]').uniqueKeys()).length).subscribe({
        next: (count) => (pendingCount.value = count),
      }),
      liveQuery(async () => {
        const entries = await opened.conflicts.toArray()
        return unresolvedConflicts(entries, await opened.notes.bulkGet(entries.map((entry) => entry.copy_id)))
      }).subscribe({ next: (entries) => (conflicts.value = entries) }),
    ]
  }

  /** Resolves after the first cycle, or at once offline or when already pulled. */
  function settleInitialSync(opened: LocalDatabase, firstCycle: Promise<void>): Promise<void> {
    return hasCompletedInitialPull(opened).then((done) => (done || !navigator.onLine ? undefined : firstCycle))
  }

  /**
   * Starts syncing the local database of `userId` (already opened by the
   * library store). `overrides` replace engine options in tests.
   */
  async function start(userId: string, overrides: Partial<SyncEngineOptions> = {}): Promise<void> {
    await stop()
    const opened = useLocalDatabase()
    db = opened
    let firstCycleDone!: () => void
    const firstCycle = new Promise<void>((resolve) => (firstCycleDone = resolve))
    watchLocalState(opened)
    engine = new SyncEngine({
      db: opened,
      userId,
      transport: syncTransportFor(userId),
      copyTitle: conflictCopyTitle,
      onRejected: logRejection,
      onStatus: (next) => {
        status.value = next
        if (!next.syncing) firstCycleDone()
      },
      ...overrides,
    })
    initialSync = settleInitialSync(opened, firstCycle)
    engine.start()
  }

  /** Stops the engine (at logout), keeping the outbox. */
  async function stop(): Promise<void> {
    await engine?.stop()
    for (const subscription of subscriptions) subscription.unsubscribe()
    subscriptions = []
    engine = null
    db = null
    status.value = idleStatus
    pendingCount.value = 0
    conflicts.value = []
    initialSync = Promise.resolve()
  }

  /**
   * Resolves when the default notebook may be created: after the first
   * complete pull, or at once offline / when that pull failed.
   */
  function waitForInitialSync(): Promise<void> {
    return initialSync
  }

  function syncNow(): Promise<CycleOutcome | null> {
    return engine ? engine.syncNow() : Promise.resolve(null)
  }

  /** « Marquer comme résolu »: the conflict entry is removed. */
  async function markConflictResolved(id: string): Promise<void> {
    await db?.conflicts.delete(id)
  }

  return {
    state,
    syncing,
    pendingCount,
    conflictCount,
    conflicts,
    conflictByCopyId,
    errorReason,
    lastSyncedAt,
    start,
    stop,
    waitForInitialSync,
    syncNow,
    markConflictResolved,
  }
})
