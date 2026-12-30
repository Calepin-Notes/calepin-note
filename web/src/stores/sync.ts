import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { liveQuery, type Subscription } from 'dexie'
import { formatDayStamp, type Note, type SyncEntity } from '@calepin/shared'
import { syncTransportFor } from '@/api/sync'
import type { ConflictEntry, LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import { useAttachmentsStore } from '@/stores/attachments'
import { i18n } from '@/i18n'
import { fitCopyTitle } from '@/helpers/field_limits'
import {
  describeFailures,
  syncStateOf,
  unresolvedConflicts,
  type SyncFailureItem,
  type SyncState,
} from '@/helpers/sync_status'
import type { SyncProblem } from '@/helpers/sync_errors'
import { SyncEngine, type CycleOutcome, type SyncEngineOptions, type SyncStatus } from '@/sync/engine'
import { adoptServerVersion, entityTable, hasCompletedInitialPull, pendingCountOf } from '@/sync/local_store'
import type { RejectionLog } from '@/sync/push_results'

export type { SyncState, SyncFailureItem }
export type SyncErrorReason = Exclude<SyncProblem, 'offline'>

const idleStatus: SyncStatus = { syncing: false, problem: null, lastSyncedAt: null }

/**
 * Localized title of a conflict copy: « Titre (conflit du JJ/MM/AAAA) »
 * (SPEC §6), kept within the title limit. Kept here: it reads the global
 * i18n instance.
 */
export function conflictCopyTitle(title: string, now: string): string {
  const { t } = i18n.global
  const date = formatDayStamp(now)
  return fitCopyTitle(title.trim() || t('notes.list.untitled'), (fitted) =>
    t('notes.conflict.copyTitle', { title: fitted, date })
  )
}

/**
 * Rejected mutations are logged with ids and reason only (SPEC §9: never
 * note content); there is no client log sink besides the console.
 */
function logRejection(rejection: RejectionLog): void {
  // eslint-disable-next-line no-console -- sync rejections must be visible to developers, without content
  console.warn('sync: mutation rejected', rejection)
}

/** Not-synced entities with a displayable name, read live from Dexie. */
async function readFailures(db: LocalDatabase): Promise<SyncFailureItem[]> {
  const entries = await db.sync_failures.toArray()
  const records = await Promise.all(entries.map((entry) => entityTable(db, entry.entity).get(entry.id)))
  const tagIds = records.flatMap((record) => (record && 'tag_id' in record ? [String(record.tag_id)] : []))
  const tags = (await db.tags.bulkGet(tagIds)).flatMap((tag) => (tag ? [[tag.id, tag.name] as const] : []))
  return describeFailures(entries, records, new Map(tags))
}

interface FirstPullWait {
  done: Promise<void>
  /** Resolves it now (offline, or the store stops). */
  cancel: () => void
  /** Re-checks after this tab's engine changed its status. */
  check: () => void
}

/**
 * Resolves once the default notebook may be created (docs/sync-protocol.md
 * "Carnet par défaut"): at once when a first pull completed before;
 * otherwise once it completes, in this tab or another one
 * (`initial_pull_done`, watched live) and this tab is not in the middle of
 * a cycle; or when a cycle could not reach the server (`cancel`, called by
 * the store). `navigator.onLine` and the `offline` event are not enough:
 * they can say offline while the server answers, and the device would then
 * create a second default notebook (issue #185). A busy cycle (another tab
 * syncing) or a server error keeps waiting.
 */
function waitForFirstPull(db: LocalDatabase, isSyncing: () => boolean): FirstPullWait {
  const wait: FirstPullWait = { done: Promise.resolve(), cancel: () => undefined, check: () => undefined }
  wait.done = new Promise<void>((resolve) => {
    let subscription: Subscription | null = null
    let pulled = false
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      subscription?.unsubscribe()
      resolve()
    }
    wait.cancel = finish
    wait.check = () => (pulled && !isSyncing() ? finish() : undefined)
    let first = true
    subscription = liveQuery(() => hasCompletedInitialPull(db)).subscribe({
      next: (value) => {
        pulled = value
        if (first && value) finish()
        first = false
        wait.check()
      },
      error: finish,
    })
  })
  return wait
}

/**
 * Sync status for the UI (indicator, conflict badge, banner and filter,
 * not-synced entities) and lifecycle of the sync engine, tied to the
 * signed-in session.
 */
export const useSyncStore = defineStore('sync', () => {
  const status = ref<SyncStatus>(idleStatus)
  const pendingCount = ref(0)
  /** Unresolved conflicts whose copy still exists. */
  const conflicts = shallowRef<ConflictEntry[]>([])
  /** Entities the server refused, kept on this device only. */
  const failures = shallowRef<SyncFailureItem[]>([])
  const failureKeys = computed(() => new Set(failures.value.map((item) => `${item.entity}:${item.id}`)))
  let engine: SyncEngine | null = null
  let db: LocalDatabase | null = null
  let subscriptions: Subscription[] = []
  const idleWait = (): FirstPullWait => ({
    done: Promise.resolve(),
    cancel: () => undefined,
    check: () => undefined,
  })
  let initialSync = idleWait()
  /**
   * Whether `waitForInitialSync` is still waiting: this device may not know
   * the account's notebooks yet, nor the place that comes after them.
   */
  const initialSyncPending = ref(false)

  const state = computed<SyncState>(() => syncStateOf(status.value.problem, pendingCount.value))
  const problem = computed(() => status.value.problem)
  const errorReason = computed<SyncErrorReason | null>(() => {
    const current = status.value.problem
    return current && current !== 'offline' ? current : null
  })
  const syncing = computed(() => status.value.syncing)
  const lastSyncedAt = computed(() => status.value.lastSyncedAt)
  const conflictCount = computed(() => conflicts.value.length)
  /** Copy note id → conflict (badge in the list, banner in the note). */
  const conflictByCopyId = computed(() => new Map(conflicts.value.map((entry) => [entry.copy_id, entry])))

  /** Whether the server refused this entity: it is on this device only (badge of the list and the sidebar). */
  function isRefused(entity: SyncEntity, id: string): boolean {
    return failureKeys.value.has(`${entity}:${id}`)
  }

  function watchLocalState(opened: LocalDatabase): void {
    subscriptions = [
      liveQuery(async () => (await opened.outbox.orderBy('[entity+id]').uniqueKeys()).length).subscribe({
        next: (count) => (pendingCount.value = count),
      }),
      liveQuery(async () => {
        const entries = await opened.conflicts.toArray()
        return unresolvedConflicts(entries, await opened.notes.bulkGet(entries.map((entry) => entry.copy_id)))
      }).subscribe({ next: (entries) => (conflicts.value = entries) }),
      liveQuery(() => readFailures(opened)).subscribe({ next: (items) => (failures.value = items) }),
    ]
  }

  /**
   * Starts syncing the local database of `userId` (already opened by the
   * library store). `overrides` replace engine options in tests.
   */
  async function start(userId: string, overrides: Partial<SyncEngineOptions> = {}): Promise<void> {
    await stop()
    const opened = useLocalDatabase()
    db = opened
    watchLocalState(opened)
    engine = new SyncEngine({
      db: opened,
      userId,
      transport: syncTransportFor(userId),
      copyTitle: conflictCopyTitle,
      onRejected: logRejection,
      onAttachmentsRemoved: (ids) => useAttachmentsStore().evict(ids),
      onStatus: (next) => {
        status.value = next
        initialSync.check()
      },
      onUnreachable: () => initialSync.cancel(),
      ...overrides,
    })
    const wait = waitForFirstPull(opened, () => status.value.syncing)
    initialSync = wait
    initialSyncPending.value = true
    void wait.done.then(() => {
      if (initialSync === wait) initialSyncPending.value = false
    })
    engine.start()
  }

  /** Stops the engine (at logout), keeping the outbox. */
  async function stop(): Promise<void> {
    initialSync.cancel()
    await engine?.stop()
    for (const subscription of subscriptions) subscription.unsubscribe()
    subscriptions = []
    engine = null
    db = null
    status.value = idleStatus
    pendingCount.value = 0
    conflicts.value = []
    failures.value = []
    initialSync = idleWait()
    initialSyncPending.value = false
  }

  /**
   * Resolves when the default notebook may be created: after a first
   * complete pull (this tab or another), or once a cycle could not reach
   * the server (offline).
   */
  function waitForInitialSync(): Promise<void> {
    return initialSync.done
  }

  function syncNow(): Promise<CycleOutcome | null> {
    return engine ? engine.syncNow() : Promise.resolve(null)
  }

  /** The server signalled new data (SSE): a cycle runs shortly. */
  function serverChanged(): void {
    engine?.serverChanged()
  }

  /** A cycle started after this call (the latest local writes included). */
  function syncAfterWrites(): Promise<CycleOutcome | null> {
    return engine ? engine.syncAfterWrites() : Promise.resolve(null)
  }

  /** Pending outbox entries of a note (0 when not syncing). */
  async function pendingCountOfNote(id: string): Promise<number> {
    return db ? pendingCountOf(db, 'notes', id) : 0
  }

  /**
   * Stores a note returned by the server (a restore) and its base, unless
   * it has pending local writes; resolves to whether it was stored.
   */
  async function adoptServerNote(note: Note): Promise<boolean> {
    return db ? adoptServerVersion(db, 'notes', note) : false
  }

  /** « Marquer comme résolu »: the conflict entry is removed. */
  async function markConflictResolved(id: string): Promise<void> {
    await db?.conflicts.delete(id)
  }

  return {
    state,
    problem,
    syncing,
    pendingCount,
    conflictCount,
    conflicts,
    conflictByCopyId,
    failures,
    isRefused,
    errorReason,
    lastSyncedAt,
    initialSyncPending,
    start,
    stop,
    waitForInitialSync,
    syncNow,
    serverChanged,
    syncAfterWrites,
    pendingCountOfNote,
    adoptServerNote,
    markConflictResolved,
  }
})
