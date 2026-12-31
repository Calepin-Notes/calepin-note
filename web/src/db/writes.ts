import Dexie, { type PromiseExtended } from 'dexie'
import type {
  AssistantPrompt,
  Note,
  NoteTag,
  Notebook,
  SyncEntity,
  SyncedEntityBase,
  Tag,
  Template,
} from '@calepin/shared'
import { newId } from '@/helpers/clock'
import type { NoteSummary } from '@/helpers/note_summary'
import { outboxEntry, type NewOutboxEntry } from '@/helpers/outbox'
import { taskLog } from '@/helpers/task_log'
import type { ConflictEntry, LocalDatabase } from './database'

export interface EntityRecords {
  notebooks: Notebook
  notes: Note
  tags: Tag
  note_tags: NoteTag
  templates: Template
  assistant_prompts: AssistantPrompt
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
  /** Every live note without its body, which may be long (`note_summaries`). */
  noteSummaries(): Promise<NoteSummary[]>
  /** Among `ids`, those of rows deleted for good (soft-deleted, kept for the sync). */
  deletedIds(entity: SyncEntity, ids: Iterable<string>): Promise<string[]>
  /** Live tag links of some notes or of some tags, read through the index. */
  linksBy(field: 'note_id' | 'tag_id', ids: Iterable<string>): Promise<NoteTag[]>
  put(writes: readonly EntityWrite[]): Promise<void>
  /** Records a conflict copy (local only, never pushed). */
  addConflict(entry: ConflictEntry): Promise<void>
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
    noteSummaries: async () => (await db.note_summaries.toArray()).filter(isLive),
    deletedIds: async (entity, ids) =>
      (await db.table<SyncedEntityBase, string>(entity).bulkGet([...ids])).flatMap((row) =>
        row && row.deleted_at !== null ? [row.id] : []
      ),
    linksBy: async (field, ids) =>
      (
        await db.note_tags
          .where(field)
          .anyOf([...ids])
          .toArray()
      ).filter(isLive),
    put: (writes) => {
      if (writes.length > 0) onPut()
      return queueWrites(db, writes)
    },
    addConflict: (entry) => db.conflicts.add(entry).then(() => undefined),
  }
}

/**
 * Stores records and queues their outbox entries. Must run inside a Dexie
 * transaction that includes the entity tables and `outbox`, so a local
 * write is never stored without the entry that will push it.
 */
export function queueWrites(db: LocalDatabase, writes: readonly EntityWrite[]): Promise<void> {
  // A chain of Dexie promises rather than nested native `async` functions:
  // awaiting those inside a transaction let it commit before the caller's
  // next operation (PrematureCommitError).
  const groups = [...Map.groupBy(writes, (write) => write.entity)]
  return storedBodies(db, writes).then((bodies) => {
    const entries = outboxEntries(writes, bodies)
    const stored = groups.reduce<Promise<unknown>>(
      (previous, [entity, group]) =>
        previous.then(() => db.table(entity).bulkPut(group.map((write) => write.record))),
      Dexie.Promise.resolve()
    )
    return stored.then(() => queueOutbox(db, entries))
  })
}

type NoteBodies = Map<string, string>

/** Bodies of the written notes before the write, by note id. */
function storedBodies(db: LocalDatabase, writes: readonly EntityWrite[]): PromiseExtended<NoteBodies> {
  const ids = writes.flatMap((write) => (write.entity === 'notes' ? [write.record.id] : []))
  if (ids.length === 0) return Dexie.Promise.resolve(new Map())
  return db.notes
    .bulkGet(ids)
    .then((notes) => new Map(notes.flatMap((note) => (note ? [[note.id, note.body] as const] : []))))
}

/** One entry per write; those of notes tell which tasks the write checked, and when. */
function outboxEntries(writes: readonly EntityWrite[], stored: NoteBodies): NewOutboxEntry[] {
  // A note written twice in one call: its second write is compared with the first.
  const bodies = new Map(stored)
  return writes.map((write) => {
    const entry = outboxEntry(write.entity, write.record.id, newId())
    if (write.entity !== 'notes') return entry
    const { id, body, updated_at } = write.record
    const task_log = taskLog(bodies.get(id), body, updated_at)
    bodies.set(id, body)
    return { ...entry, task_log }
  })
}

function queueOutbox(db: LocalDatabase, entries: readonly NewOutboxEntry[]): Promise<void> {
  if (entries.length === 0) return Dexie.Promise.resolve()
  return db.outbox.bulkAdd(entries).then(() => undefined)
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
  const tables = [
    db.notebooks,
    db.notes,
    db.note_summaries,
    db.tags,
    db.note_tags,
    db.templates,
    db.assistant_prompts,
    db.outbox,
    db.conflicts,
  ]
  let wrote = false
  const result = await db.transaction('rw', tables, () => work(transactionOf(db, () => (wrote = true))))
  if (wrote) notifyLocalWrite()
  return result
}

export async function writeEntities(db: LocalDatabase, writes: readonly EntityWrite[]): Promise<void> {
  await runWrite(db, (tx) => tx.put(writes))
}
