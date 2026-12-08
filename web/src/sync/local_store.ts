import {
  maxPushMutations,
  syncEntities,
  type NoteTag,
  type SyncEntity,
  type SyncMutation,
  type SyncPullResponse,
  type SyncedEntityBase,
} from '@calepin/shared'
import type { LocalDatabase, OutboxEntry } from '@/db/database'
import { runWrite } from '@/db/writes'
import { reconcileDefaultNotebooks } from '@/helpers/default_notebook'
import { entityKey } from '@/helpers/outbox'
import { prepareBatch } from '@/helpers/sync_batch'
import { planPull } from '@/helpers/sync_pull'

/** `sync_state` keys. */
export const syncStateKeys = {
  cursor: 'last_seq',
  initialPullDone: 'initial_pull_done',
} as const

/** Every table a sync transaction may touch. */
export function syncTables(db: LocalDatabase) {
  return [
    ...syncEntities.map((entity) => db.table(entity)),
    db.outbox,
    db.bases,
    db.conflicts,
    db.sync_state,
  ]
}

export function entityTable(db: LocalDatabase, entity: SyncEntity) {
  return db.table<SyncedEntityBase, string>(entity)
}

async function loadRecords(db: LocalDatabase, entries: readonly OutboxEntry[]) {
  const grouped = Map.groupBy(entries, (entry) => entry.entity)
  const loaded = await Promise.all(
    [...grouped].map(async ([entity, items]) => {
      const ids = [...new Set(items.map((item) => item.id))]
      const rows = await entityTable(db, entity).bulkGet(ids)
      return rows.flatMap((row) => (row ? [[entityKey(entity, row.id), row] as const] : []))
    })
  )
  return new Map(loaded.flat())
}

/**
 * Freezes the next batch in the outbox (docs/sync-protocol.md "File
 * d'attente") and returns the mutations to send.
 */
export async function freezeNextBatch(db: LocalDatabase): Promise<SyncMutation[]> {
  return db.transaction('rw', syncTables(db), async () => {
    const entries = await db.outbox.orderBy('seq').toArray()
    const records = await loadRecords(db, entries)
    const plan = prepareBatch({ entries, records, limit: maxPushMutations })
    await db.outbox.bulkPut(plan.freeze)
    await db.outbox.bulkDelete(plan.drop)
    return plan.mutations
  })
}

/** Entities with an outbox entry (their local version is not overwritten). */
export async function pendingKeys(db: LocalDatabase): Promise<Set<string>> {
  const entries = await db.outbox.toArray()
  return new Set(entries.map((entry) => entityKey(entry.entity, entry.id)))
}

/**
 * Applies one pulled page and moves the cursor, in one transaction.
 */
export async function applyPullPage(db: LocalDatabase, page: SyncPullResponse): Promise<void> {
  await db.transaction('rw', syncTables(db), async () => {
    const plan = planPull(page.changes, await pendingKeys(db))
    await Promise.all(
      [...plan.records].map(([entity, records]) => db.table(entity).bulkPut(records))
    )
    await db.bases.bulkPut(plan.bases)
    await db.sync_state.put({ key: syncStateKeys.cursor, value: page.next_seq })
  })
}

export async function readCursor(db: LocalDatabase): Promise<number> {
  const entry = await db.sync_state.get(syncStateKeys.cursor)
  return typeof entry?.value === 'number' ? entry.value : 0
}

export async function markInitialPullDone(db: LocalDatabase): Promise<void> {
  await db.sync_state.put({ key: syncStateKeys.initialPullDone, value: true })
}

export async function hasCompletedInitialPull(db: LocalDatabase): Promise<boolean> {
  return (await db.sync_state.get(syncStateKeys.initialPullDone))?.value === true
}

/** Keeps one default notebook after a pull, by an ordinary local write. */
export async function reconcileDefaults(db: LocalDatabase, now: string): Promise<void> {
  await runWrite(db, async (tx) => {
    const changed = reconcileDefaultNotebooks(await tx.all('notebooks'), now)
    await tx.put(changed.map((record) => ({ entity: 'notebooks' as const, record })))
  })
}

/** Live tag links of a note (copied with a conflict copy). */
export async function liveLinksOf(db: LocalDatabase, noteId: string): Promise<NoteTag[]> {
  const links = await db.note_tags.where('note_id').equals(noteId).toArray()
  return links.filter((link) => link.deleted_at === null)
}
