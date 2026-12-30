import {
  maxPushBytes,
  maxPushMutations,
  syncEntities,
  type NoteTag,
  type SyncEntity,
  type SyncMutation,
  type SyncPullResponse,
  type SyncedEntityBase,
} from '@calepin/shared'
import type { LocalDatabase } from '@/db/database'
import { runWrite } from '@/db/writes'
import { duplicatePrompts } from '@/helpers/assistant_prompt_records'
import { reconcileDefaultNotebooks } from '@/helpers/default_notebook'
import { entityKey } from '@/helpers/outbox'
import { prepareBatch } from '@/helpers/sync_batch'
import { activityCutoff, planPull } from '@/helpers/sync_pull'
import { serverBase } from '@/helpers/sync_results'
import { rememberDeletedLinks } from './restored_links'

/** `sync_state` keys. */
export const syncStateKeys = {
  cursor: 'last_seq',
  initialPullDone: 'initial_pull_done',
  /** Set once the pull has been (re)started from 0 with attachments included. */
  attachmentsBackfilled: 'attachments_backfilled',
  /** Same for the public links of notes (`include_shares`). */
  sharesBackfilled: 'shares_backfilled',
  /** Same for the prompts of the AI assistant (`include_assistant_prompts`). */
  assistantPromptsBackfilled: 'assistant_prompts_backfilled',
} as const

/** Every table a sync transaction may touch. */
export function syncTables(db: LocalDatabase) {
  return [
    ...syncEntities.map((entity) => db.table(entity)),
    db.outbox,
    db.bases,
    db.conflicts,
    db.sync_state,
    db.sync_failures,
    db.agent_activity,
    db.attachments,
    db.attachment_blobs,
    db.attachment_deletions,
    db.shared_notes,
  ]
}

export function entityTable(db: LocalDatabase, entity: SyncEntity) {
  return db.table<SyncedEntityBase, string>(entity)
}

/** Loads records by `entityKey`; a missing one maps to null. */
async function loadRecords(db: LocalDatabase, keys: readonly string[]) {
  const grouped = Map.groupBy(keys, (key) => key.slice(0, key.indexOf(':')) as SyncEntity)
  const loaded = await Promise.all(
    [...grouped].map(async ([entity, items]) => {
      const ids = items.map((key) => key.slice(entity.length + 1))
      const rows = await entityTable(db, entity).bulkGet(ids)
      return ids.map((id, index) => [entityKey(entity, id), rows[index] ?? null] as const)
    })
  )
  return loaded.flat()
}

export interface FreezeOptions {
  limit?: number
  maxBytes?: number
}

/** Plans the next batch from a consistent read: only the records it asks for are loaded. */
async function planNextBatch(db: LocalDatabase, options: FreezeOptions) {
  return db.transaction('r', syncTables(db), async () => {
    const entries = await db.outbox.orderBy('seq').toArray()
    const records = new Map<string, SyncedEntityBase | null>()
    const input = {
      entries,
      records,
      limit: options.limit ?? maxPushMutations,
      maxBytes: options.maxBytes ?? maxPushBytes,
    }
    for (;;) {
      const step = prepareBatch(input)
      if (step.plan) return step.plan
      for (const [key, record] of await loadRecords(db, step.missing)) records.set(key, record)
    }
  })
}

/**
 * Freezes the next batch in the outbox (docs/sync-protocol.md "File
 * d'attente") and returns the mutations to send. The plan is made in a
 * read-only transaction; the read-write one only stores it, so local
 * writes are not held back. A write made in between adds its own entry,
 * sent with the next batch.
 */
export async function freezeNextBatch(
  db: LocalDatabase,
  options: FreezeOptions = {}
): Promise<SyncMutation[]> {
  const plan = await planNextBatch(db, options)
  if (plan.freeze.length > 0 || plan.drop.length > 0) {
    await db.transaction('rw', db.outbox, async () => {
      await db.outbox.bulkPut(plan.freeze)
      await db.outbox.bulkDelete(plan.drop)
    })
  }
  return plan.mutations
}

/** Entities with an outbox entry (their local version is not overwritten). */
export async function pendingKeys(db: LocalDatabase): Promise<Set<string>> {
  const entries = await db.outbox.toArray()
  return new Set(entries.map((entry) => entityKey(entry.entity, entry.id)))
}

/**
 * Applies one pulled page and moves the cursor, in one transaction.
 * Returns the ids of the attachments removed by the page, so the caller can
 * release what it holds for them (object URLs).
 */
export async function applyPullPage(db: LocalDatabase, page: SyncPullResponse): Promise<string[]> {
  let removed: string[] = []
  await db.transaction('rw', syncTables(db), async () => {
    const deletions = await db.attachment_deletions.toArray()
    const pending = await pendingKeys(db)
    await rememberDeletedLinks(db, page.changes, pending)
    const plan = planPull(page.changes, pending, new Set(deletions.map((entry) => entry.id)))
    await Promise.all([...plan.records].map(([entity, records]) => db.table(entity).bulkPut(records)))
    await db.bases.bulkPut(plan.bases)
    await db.agent_activity.bulkPut(plan.activity)
    await db.attachments.bulkPut(plan.attachments)
    await db.attachment_blobs.bulkDelete(plan.removedAttachments)
    await db.shared_notes.bulkPut(plan.sharedNotes)
    removed = plan.removedAttachments
    await db.agent_activity.where('created_at').below(activityCutoff(new Date())).delete()
    await db.sync_state.put({ key: syncStateKeys.cursor, value: page.next_seq })
  })
  return removed
}

export async function readCursor(db: LocalDatabase): Promise<number> {
  const entry = await db.sync_state.get(syncStateKeys.cursor)
  return typeof entry?.value === 'number' ? entry.value : 0
}

/** Flags of the entities sent only when asked for, each needing one pull from 0. */
const backfillKeys = [
  syncStateKeys.attachmentsBackfilled,
  syncStateKeys.sharesBackfilled,
  syncStateKeys.assistantPromptsBackfilled,
] as const

/**
 * The server cursor is global and some entities are only sent when asked
 * for (`include_attachments`, `include_shares`,
 * `include_assistant_prompts`): a device whose cursor moved before it asked
 * for them would never receive the older rows. Once
 * per device and per flag, rewinds the cursor to 0 so that the next pull
 * brings them (applying a page again is idempotent; pending local changes
 * are kept by `planPull`). A new device records every flag at once: its
 * cursor is already 0.
 */
export async function ensurePullBackfill(db: LocalDatabase): Promise<void> {
  await db.transaction('rw', db.sync_state, async () => {
    const entries = await db.sync_state.bulkGet([...backfillKeys])
    if (entries.every((entry) => entry?.value === true)) return
    await db.sync_state.put({ key: syncStateKeys.cursor, value: 0 })
    await db.sync_state.bulkPut(backfillKeys.map((key) => ({ key, value: true })))
  })
}

export async function markInitialPullDone(db: LocalDatabase): Promise<void> {
  await db.sync_state.put({ key: syncStateKeys.initialPullDone, value: true })
}

export async function hasCompletedInitialPull(db: LocalDatabase): Promise<boolean> {
  return (await db.sync_state.get(syncStateKeys.initialPullDone))?.value === true
}

/**
 * Keeps one default notebook and one copy of each prompt after a pull, by
 * ordinary local writes: two devices may have added the same ones apart.
 */
export async function reconcileDefaults(db: LocalDatabase, now: string): Promise<void> {
  await runWrite(db, async (tx) => {
    const changed = reconcileDefaultNotebooks(await tx.all('notebooks'), now)
    const prompts = duplicatePrompts(await tx.all('assistant_prompts'), now)
    await tx.put([
      ...changed.map((record) => ({ entity: 'notebooks' as const, record })),
      ...prompts.map((record) => ({ entity: 'assistant_prompts' as const, record })),
    ])
  })
}

/**
 * Stores a server version received outside a pull (the answer of a
 * restore) and makes it the base, unless the entity has a pending local
 * write: then the push of that write meets the server version as a
 * conflict, merged as usual. The outbox is never touched.
 */
export async function adoptServerVersion(
  db: LocalDatabase,
  entity: SyncEntity,
  record: SyncedEntityBase
): Promise<boolean> {
  return db.transaction('rw', syncTables(db), async () => {
    if ((await db.outbox.where('[entity+id]').equals([entity, record.id]).count()) > 0) return false
    await entityTable(db, entity).put(record)
    await db.bases.put(serverBase(entity, { ...record }))
    return true
  })
}

/** Pending outbox entries of one entity. */
export async function pendingCountOf(db: LocalDatabase, entity: SyncEntity, id: string): Promise<number> {
  return db.outbox.where('[entity+id]').equals([entity, id]).count()
}

/** Live tag links of a note (copied with a conflict copy). */
export async function liveLinksOf(db: LocalDatabase, noteId: string): Promise<NoteTag[]> {
  const links = await db.note_tags.where('note_id').equals(noteId).toArray()
  return links.filter((link) => link.deleted_at === null)
}
