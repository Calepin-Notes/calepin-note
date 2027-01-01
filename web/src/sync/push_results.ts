import {
  resolveDeletion,
  type Note,
  type NoteTag,
  type SyncEntity,
  type SyncMutation,
  type SyncMutationResult,
  type SyncedEntityBase,
  type Tag,
} from '@calepin/shared'
import type { LocalDatabase, OutboxEntry, SyncFailureEntry } from '@/db/database'
import { queueWrites, type EntityWrite } from '@/db/writes'
import { buildMutation, entityKey, outboxEntry } from '@/helpers/outbox'
import { planConflict, type ConflictPlan } from '@/helpers/sync_conflicts'
import {
  acceptedBase,
  acceptedRecord,
  mutationKey,
  rejectionAction,
  rejectionSummary,
  serverBase,
  type AcceptedResult,
  type ConflictResult,
  type RejectedResult,
  type RejectionAction,
  type RejectionLog,
} from '@/helpers/sync_results'
import { mergeTaskLogs, withoutTasksDone, type TaskLogEntry } from '@/helpers/task_log'
import { planDuplicateTag } from '@/helpers/sync_tags'
import { freesItsName, intermediateTagName, waitsForItself, type PendingTagName } from '@/helpers/tag_renames'
import { entityTable, liveLinksOf, pendingKeys, syncTables } from './local_store'
import { rememberLinksOfRestoredNote } from './restored_links'

export type { RejectionLog }

export interface ResultContext {
  db: LocalDatabase
  now: string
  newId: () => string
  /** Localized title of a conflict copy. */
  copyTitle: (title: string) => string
  onRejected: (rejection: RejectionLog) => void
}

interface FrozenEntry extends OutboxEntry {
  seq: number
  payload: SyncMutation
}

/** State of one `applyPushResults` call. */
interface PushScope extends ResultContext {
  /** Entities sent again later (see `rejectionAction`). */
  deferred: Set<string>
  /** Tags given an intermediate name (see `breakNameCircle`). */
  renamedAside: Set<string>
}

async function frozenByMutation(db: LocalDatabase): Promise<Map<string, FrozenEntry>> {
  const entries = (await db.outbox.toArray()).filter(
    (entry): entry is FrozenEntry => entry.payload !== undefined && entry.seq !== undefined
  )
  return new Map(entries.map((entry) => [entry.payload.mutation_id, entry]))
}

async function applyAccepted(scope: PushScope, entry: FrozenEntry, result: AcceptedResult) {
  const { db } = scope
  await db.outbox.delete(entry.seq)
  const table = entityTable(db, entry.entity)
  const record = await table.get(entry.id)
  if (record) await table.put(acceptedRecord(record, result))
  await db.bases.put(acceptedBase(entry.payload, result))
  await db.sync_failures.delete([entry.entity, entry.id])
}

/** Every outbox entry of an entity is dropped: its local version is replaced. */
async function dropEntries(db: LocalDatabase, entity: OutboxEntry['entity'], id: string): Promise<void> {
  await db.outbox.where('[entity+id]').equals([entity, id]).delete()
}

/** Stores a server version (and base) unless the entity has a pending local write. */
async function storeUnlessPending(
  db: LocalDatabase,
  entity: OutboxEntry['entity'],
  record: SyncedEntityBase
) {
  if ((await pendingKeys(db)).has(entityKey(entity, record.id))) return
  await entityTable(db, entity).put(record)
  await db.bases.put(serverBase(entity, { ...record }))
}

async function hasPendingDeletion(
  db: LocalDatabase,
  entity: OutboxEntry['entity'],
  id: string
): Promise<boolean> {
  const pending = await db.outbox.where('[entity+id]').equals([entity, id]).count()
  const record = await entityTable(db, entity).get(id)
  const deletedLocally = record !== undefined && record.deleted_at !== null
  return pending > 0 && deletedLocally
}

/** Every tag of the device: the name it holds on the server (its base) and the local one. */
async function pendingTagNames(db: LocalDatabase): Promise<PendingTagName[]> {
  const tags = await db.tags.toArray()
  const bases = await db.bases.bulkGet(tags.map((tag): [SyncEntity, string] => ['tags', tag.id]))
  const pending = await pendingKeys(db)
  return tags.map((tag, index) => {
    const base = bases[index]?.record
    return {
      id: tag.id,
      held: base && !base.deleted_at ? String(base.name) : null,
      wanted: tag.deleted_at === null ? tag.name : null,
      pending: pending.has(entityKey('tags', tag.id)),
    }
  })
}

/** The entity a `duplicate` collides with is about to be deleted, or renamed (tags). */
async function isBeingFreed(db: LocalDatabase, entity: OutboxEntry['entity'], server: SyncedEntityBase) {
  if (await hasPendingDeletion(db, entity, server.id)) return true
  if (entity !== 'tags') return false
  const local = await db.tags.get(server.id)
  const pending = (await pendingKeys(db)).has(entityKey('tags', server.id))
  const held = (server as Tag).name
  return local !== undefined && freesItsName({ id: local.id, held, wanted: local.name, pending })
}

/** `merge_tag`: links of the local tag move to the existing one, the local tag is deleted. */
async function mergeTag(scope: PushScope, entry: FrozenEntry, existing: Tag) {
  const { db } = scope
  const local = await db.tags.get(entry.id)
  await storeUnlessPending(db, 'tags', existing)
  if (!local) return
  const ids = [local.id, existing.id]
  const links = (await db.note_tags.where('tag_id').anyOf(ids).toArray()).filter(
    (link) => link.deleted_at === null
  )
  const plan = planDuplicateTag({ local, existing, links, now: scope.now })
  await queueWrites(db, [
    { entity: 'tags', record: plan.tag },
    ...plan.links.map((record): EntityWrite => ({ entity: 'note_tags', record })),
  ])
}

/** `adopt_link`: the server link replaces the local duplicate, which disappears without a push. */
async function adoptLink(scope: PushScope, entry: FrozenEntry, existing: NoteTag) {
  const { db } = scope
  await storeUnlessPending(db, 'note_tags', existing)
  await dropEntries(db, 'note_tags', entry.id)
  await db.note_tags.delete(entry.id)
  await db.bases.delete(['note_tags', entry.id])
  await db.sync_failures.delete(['note_tags', entry.id])
}

/**
 * Tags exchanging their names: one of them first takes an intermediate
 * name, as a payload already frozen, so that it is sent before the renames
 * waiting for its name. One per circle: the next tags no longer wait for
 * themselves once it is queued.
 */
async function breakNameCircle(scope: PushScope, entry: FrozenEntry) {
  const { db } = scope
  const names = await pendingTagNames(db)
  const queued = names.map((tag) => ({
    ...tag,
    // A tag on its way to an intermediate name holds none of the circle's names any more.
    held: scope.renamedAside.has(tag.id) ? null : tag.held,
    pending: tag.pending || tag.id === entry.id,
  }))
  const local = await db.tags.get(entry.id)
  if (!local || !waitsForItself(entry.id, queued)) return
  const record: Tag = { ...local, name: intermediateTagName(local.name, scope.newId) }
  const mutationId = scope.newId()
  const orders = (await db.outbox.toArray()).map((queuedEntry) => queuedEntry.send_order ?? -1)
  await db.outbox.add({
    ...outboxEntry('tags', entry.id, mutationId),
    payload: buildMutation('tags', record, mutationId),
    send_order: Math.max(-1, ...orders) + 1,
  })
  scope.renamedAside.add(entry.id)
}

/** Queues an entity again, under a new mutation id, with the checked tasks still to send. */
async function requeue(scope: PushScope, entry: FrozenEntry, log: TaskLogEntry[] | undefined) {
  await scope.db.outbox.add({
    ...outboxEntry(entry.entity, entry.id, scope.newId()),
    ...(log && { task_log: log }),
  })
}

/** `defer`: the same entity is queued again, under a new mutation id. */
async function defer(scope: PushScope, entry: FrozenEntry) {
  scope.deferred.add(mutationKey(entry))
  if (entry.entity === 'tags') await breakNameCircle(scope, entry)
  await requeue(scope, entry, entry.task_log)
}

/** `restore_server`: the server version replaces the refused local one. */
async function restoreServer(scope: PushScope, entry: FrozenEntry, server: SyncedEntityBase) {
  const { db } = scope
  await dropEntries(db, entry.entity, entry.id)
  await entityTable(db, entry.entity).put(server)
  await db.bases.put(serverBase(entry.entity, { ...server }))
  await db.sync_failures.delete([entry.entity, entry.id])
}

/** `mark_failed`: kept locally, listed as not synced. */
export async function markFailed(
  db: LocalDatabase,
  payload: Pick<SyncMutation, 'entity' | 'id'>,
  failure: Pick<SyncFailureEntry, 'reason' | 'created_at'>
): Promise<void> {
  await db.sync_failures.put({ entity: payload.entity, id: payload.id, ...failure })
}

type RejectionHandler = (scope: PushScope, entry: FrozenEntry, result: RejectedResult) => Promise<void>

const rejectionHandlers: Record<RejectionAction, RejectionHandler> = {
  merge_tag: (scope, entry, result) => mergeTag(scope, entry, result.server as unknown as Tag),
  adopt_link: (scope, entry, result) => adoptLink(scope, entry, result.server as unknown as NoteTag),
  defer: (scope, entry) => defer(scope, entry),
  restore_server: (scope, entry, result) =>
    restoreServer(scope, entry, result.server as unknown as SyncedEntityBase),
  mark_failed: (scope, entry, result) =>
    markFailed(scope.db, entry, { reason: result.reason, created_at: scope.now }),
}

async function applyRejected(scope: PushScope, entry: FrozenEntry, result: RejectedResult) {
  const { db } = scope
  await db.outbox.delete(entry.seq)
  scope.onRejected(rejectionSummary(entry.payload, result))
  const holder = result.reason === 'duplicate' ? result.server : undefined
  const action = rejectionAction({
    payload: entry.payload,
    result,
    deferred: scope.deferred,
    duplicateIsBeingFreed:
      holder !== undefined && (await isBeingFreed(db, entry.entity, holder as unknown as SyncedEntityBase)),
  })
  await rejectionHandlers[action](scope, entry, result)
}

/**
 * Checked tasks of a note in conflict still to send: those of its entries,
 * without the tasks the server version already has checked.
 */
async function unsentTaskLog(
  db: LocalDatabase,
  entry: FrozenEntry,
  server: SyncedEntityBase
): Promise<TaskLogEntry[] | undefined> {
  if (entry.entity !== 'notes') return undefined
  const entries = await db.outbox.where('[entity+id]').equals([entry.entity, entry.id]).sortBy('seq')
  const log = mergeTaskLogs(entries)
  return log && withoutTasksDone(log, (server as Note).body)
}

async function storeConflictPlan(
  scope: PushScope,
  entry: FrozenEntry,
  { plan, log }: { plan: ConflictPlan; log: TaskLogEntry[] | undefined }
) {
  const { db } = scope
  await entityTable(db, entry.entity).put(plan.record)
  if (plan.repush) await requeue(scope, entry, log)
  if (!plan.copy) return
  await queueWrites(db, [
    { entity: 'notes', record: plan.copy.note },
    ...plan.copy.links.map((record): EntityWrite => ({ entity: 'note_tags', record })),
  ])
  await db.conflicts.add(plan.copy.conflict)
  // The local version lives on in the copy: so do the checks made in it.
  if (log) await db.outbox.where('[entity+id]').equals(['notes', plan.copy.note.id]).modify({ task_log: log })
}

async function applyConflict(scope: PushScope, entry: FrozenEntry, result: ConflictResult) {
  const { db } = scope
  const server = result.server as unknown as SyncedEntityBase
  const base = (await db.bases.get([entry.entity, entry.id]))?.record ?? null
  const log = await unsentTaskLog(db, entry, server)
  await dropEntries(db, entry.entity, entry.id)
  await db.bases.put(serverBase(entry.entity, result.server))
  const local = await entityTable(db, entry.entity).get(entry.id)
  if (!local) {
    await entityTable(db, entry.entity).put(server)
    return
  }
  if (entry.entity === 'notes' && resolveDeletion(local, server) === 'restore_local') {
    await rememberLinksOfRestoredNote(db, entry.id)
  }
  const plan = planConflict({
    entity: entry.entity,
    local,
    server,
    base,
    localLinks: entry.entity === 'notes' ? await liveLinksOf(db, entry.id) : [],
    now: scope.now,
    newId: scope.newId,
    copyTitle: scope.copyTitle,
  })
  await storeConflictPlan(scope, entry, { plan, log })
}

type Handler<R> = (scope: PushScope, entry: FrozenEntry, result: R) => Promise<void>

const handlers: { [S in SyncMutationResult['status']]: Handler<Extract<SyncMutationResult, { status: S }>> } =
  {
    accepted: applyAccepted,
    rejected: applyRejected,
    conflict: applyConflict,
  }

async function applyResult(scope: PushScope, entry: FrozenEntry, result: SyncMutationResult) {
  const handler = handlers[result.status] as Handler<SyncMutationResult>
  await handler(scope, entry, result)
}

/**
 * Applies the results of a push, in order, in one transaction
 * (docs/sync-protocol.md "Résultats de poussée").
 */
export async function applyPushResults(
  context: ResultContext,
  results: readonly SyncMutationResult[]
): Promise<void> {
  const { db } = context
  const scope: PushScope = { ...context, deferred: new Set(), renamedAside: new Set() }
  await db.transaction('rw', syncTables(db), async () => {
    const frozen = await frozenByMutation(db)
    for (const result of results) {
      const entry = frozen.get(result.mutation_id)
      if (entry) await applyResult(scope, entry, result)
    }
  })
}

/**
 * A mutation the server keeps refusing as a request (400, 413, 422 when
 * sent alone): it is dropped from the outbox and its entity listed as not
 * synced, so the rest of the queue goes on (docs/sync-protocol.md "Lots
 * refusés").
 */
export async function rejectAlone(context: ResultContext, mutation: SyncMutation): Promise<void> {
  const { db } = context
  await db.transaction('rw', syncTables(db), async () => {
    const entry = (await frozenByMutation(db)).get(mutation.mutation_id)
    if (!entry) return
    await db.outbox.delete(entry.seq)
    await markFailed(db, entry, { reason: 'request', created_at: context.now })
  })
  context.onRejected({ entity: mutation.entity, id: mutation.id, op: mutation.op, reason: 'request' })
}
