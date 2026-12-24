import {
  resolveDeletion,
  type NoteTag,
  type SyncMutation,
  type SyncMutationResult,
  type SyncedEntityBase,
  type Tag,
} from '@calepin/shared'
import type { LocalDatabase, OutboxEntry, SyncFailureEntry } from '@/db/database'
import { queueWrites, type EntityWrite } from '@/db/writes'
import { entityKey, outboxEntry } from '@/helpers/outbox'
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
import { planDuplicateTag } from '@/helpers/sync_tags'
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

/** `defer`: the same entity is queued again, under a new mutation id. */
async function defer(scope: PushScope, entry: FrozenEntry) {
  scope.deferred.add(mutationKey(entry))
  await scope.db.outbox.add(outboxEntry(entry.entity, entry.id, scope.newId()))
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
  const duplicateId = result.reason === 'duplicate' ? String(result.server?.id ?? '') : ''
  const action = rejectionAction({
    payload: entry.payload,
    result,
    deferred: scope.deferred,
    duplicateIsBeingDeleted: duplicateId !== '' && (await hasPendingDeletion(db, entry.entity, duplicateId)),
  })
  await rejectionHandlers[action](scope, entry, result)
}

async function storeConflictPlan(scope: PushScope, entry: FrozenEntry, plan: ConflictPlan) {
  const { db } = scope
  await entityTable(db, entry.entity).put(plan.record)
  if (plan.repush) await db.outbox.add(outboxEntry(entry.entity, entry.id, scope.newId()))
  if (!plan.copy) return
  await queueWrites(db, [
    { entity: 'notes', record: plan.copy.note },
    ...plan.copy.links.map((record): EntityWrite => ({ entity: 'note_tags', record })),
  ])
  await db.conflicts.add(plan.copy.conflict)
}

async function applyConflict(scope: PushScope, entry: FrozenEntry, result: ConflictResult) {
  const { db } = scope
  const server = result.server as unknown as SyncedEntityBase
  const base = (await db.bases.get([entry.entity, entry.id]))?.record ?? null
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
  await storeConflictPlan(scope, entry, plan)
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
  const scope: PushScope = { ...context, deferred: new Set() }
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
