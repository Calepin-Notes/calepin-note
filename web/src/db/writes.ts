import type { Note, NoteTag, Notebook, SyncEntity, Tag, Template } from '@calepin/shared'
import { newId } from '@/helpers/clock'
import { outboxEntry } from '@/helpers/outbox'
import type { LocalDatabase } from './database'

export interface EntityRecords {
  notebooks: Notebook
  notes: Note
  tags: Tag
  note_tags: NoteTag
  templates: Template
}

export type EntityWrite = {
  [E in SyncEntity]: { entity: E; record: EntityRecords[E] }
}[SyncEntity]

/**
 * Reads and writes inside one Dexie transaction. Reads return live rows only
 * (not soft-deleted); every `put` also queues its outbox mutation.
 */
export interface WriteTransaction {
  get<E extends SyncEntity>(entity: E, id: string): Promise<EntityRecords[E] | undefined>
  getMany<E extends SyncEntity>(entity: E, ids: Iterable<string>): Promise<EntityRecords[E][]>
  all<E extends SyncEntity>(entity: E): Promise<EntityRecords[E][]>
  /** Live tag links of some notes or of some tags, read through the index. */
  linksBy(field: 'note_id' | 'tag_id', ids: Iterable<string>): Promise<NoteTag[]>
  put(writes: readonly EntityWrite[]): Promise<void>
}

function isLive<T extends { deleted_at: string | null }>(row: T | undefined): row is T {
  return row !== undefined && row.deleted_at === null
}

function transactionOf(db: LocalDatabase, onPut: () => void): WriteTransaction {
  const table = <E extends SyncEntity>(entity: E) => db.table<EntityRecords[E], string>(entity)
  return {
    get: async (entity, id) => {
      const row = await table(entity).get(id)
      return isLive(row) ? row : undefined
    },
    getMany: async (entity, ids) => (await table(entity).bulkGet([...ids])).filter(isLive),
    all: async (entity) => (await table(entity).toArray()).filter(isLive),
    linksBy: async (field, ids) =>
      (
        await db.note_tags
          .where(field)
          .anyOf([...ids])
          .toArray()
      ).filter(isLive),
    put: async (writes) => {
      if (writes.length > 0) onPut()
      await queueWrites(db, writes)
    },
  }
}

/**
 * Stores records and queues their outbox entries. Must run inside a Dexie
 * transaction that includes the entity tables and `outbox`, so a local
 * write is never stored without the entry that will push it.
 */
export async function queueWrites(db: LocalDatabase, writes: readonly EntityWrite[]): Promise<void> {
  if (writes.length === 0) return
  await Promise.all(writes.map((write) => db.table(write.entity).put(write.record)))
  await db.outbox.bulkAdd(writes.map((write) => outboxEntry(write.entity, write.record.id, newId())))
}

const localWriteListeners = new Set<() => void>()

/**
 * Called after each committed local write (the sync engine schedules a
 * push 2 s after the last one). Returns the unsubscribe function.
 */
export function onLocalWrite(listener: () => void): () => void {
  localWriteListeners.add(listener)
  return () => localWriteListeners.delete(listener)
}

function notifyLocalWrite(): void {
  for (const listener of localWriteListeners) listener()
}

/**
 * Runs a read-modify-write atomically: changes are computed from the stored
 * rows (never from a possibly stale UI snapshot) and a local write is never
 * stored without the mutation that will push it. Dexie serializes these
 * transactions, across tabs too.
 */
export async function runWrite<T>(db: LocalDatabase, work: (tx: WriteTransaction) => Promise<T>): Promise<T> {
  const tables = [db.notebooks, db.notes, db.tags, db.note_tags, db.templates, db.outbox]
  let wrote = false
  const result = await db.transaction('rw', tables, () => work(transactionOf(db, () => (wrote = true))))
  if (wrote) notifyLocalWrite()
  return result
}

export async function writeEntities(db: LocalDatabase, writes: readonly EntityWrite[]): Promise<void> {
  await runWrite(db, (tx) => tx.put(writes))
}
