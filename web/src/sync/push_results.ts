import type { SyncMutation, SyncMutationResult, SyncedEntityBase, Tag } from '@calepin/shared'
import type { LocalDatabase, OutboxEntry } from '@/db/database'
import { queueWrites, type EntityWrite } from '@/db/writes'
import { outboxEntry } from '@/helpers/outbox'
import { planConflict, type ConflictPlan } from '@/helpers/sync_conflicts'
import {
  acceptedBase,
  acceptedRecord,
  rejectionSummary,
  serverBase,
  type AcceptedResult,
  type ConflictResult,
  type RejectedResult,
} from '@/helpers/sync_results'
import { planDuplicateTag } from '@/helpers/sync_tags'
import { entityTable, liveLinksOf, pendingKeys, syncTables } from './local_store'

/** What a rejected mutation leaves in the logs: ids and reason, never content. */
export type RejectionLog = ReturnType<typeof rejectionSummary>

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

async function frozenByMutation(db: LocalDatabase): Promise<Map<string, FrozenEntry>> {
  const entries = (await db.outbox.toArray()).filter(
    (entry): entry is FrozenEntry => entry.payload !== undefined && entry.seq !== undefined
  )
  return new Map(entries.map((entry) => [entry.payload.mutation_id, entry]))
}

async function applyAccepted(context: ResultContext, entry: FrozenEntry, result: AcceptedResult) {
  const { db } = context
  await db.outbox.delete(entry.seq)
  const table = entityTable(db, entry.entity)
  const record = await table.get(entry.id)
  if (record) await table.put(acceptedRecord(record, result))
  await db.bases.put(acceptedBase(entry.payload, result))
}

/** Stores the existing tag of a `duplicate` rejection, unless edited locally. */
async function storeServerTag(db: LocalDatabase, existing: Tag): Promise<void> {
  if ((await pendingKeys(db)).has(`tags:${existing.id}`)) return
  await db.tags.put(existing)
  await db.bases.put(serverBase('tags', { ...existing }))
}

async function remapDuplicateTag(context: ResultContext, entry: FrozenEntry, existing: Tag) {
  const { db } = context
  const local = await db.tags.get(entry.id)
  await storeServerTag(db, existing)
  if (!local) return
  const links = (await db.note_tags.toArray()).filter((link) => link.deleted_at === null)
  const plan = planDuplicateTag({ local, existing, links, now: context.now })
  await queueWrites(db, [
    { entity: 'tags', record: plan.tag },
    ...plan.links.map((record): EntityWrite => ({ entity: 'note_tags', record })),
  ])
}

async function applyRejected(context: ResultContext, entry: FrozenEntry, result: RejectedResult) {
  await context.db.outbox.delete(entry.seq)
  context.onRejected(rejectionSummary(entry.payload, result))
  const isTagDuplicate = result.reason === 'duplicate' && entry.entity === 'tags' && result.server
  if (isTagDuplicate) await remapDuplicateTag(context, entry, result.server as unknown as Tag)
}

async function storeConflictPlan(context: ResultContext, entry: FrozenEntry, plan: ConflictPlan) {
  const { db } = context
  await entityTable(db, entry.entity).put(plan.record)
  if (plan.repush) await db.outbox.add(outboxEntry(entry.entity, entry.id, context.newId()))
  if (!plan.copy) return
  await queueWrites(db, [
    { entity: 'notes', record: plan.copy.note },
    ...plan.copy.links.map((record): EntityWrite => ({ entity: 'note_tags', record })),
  ])
  await db.conflicts.add(plan.copy.conflict)
}

async function applyConflict(context: ResultContext, entry: FrozenEntry, result: ConflictResult) {
  const { db } = context
  const server = result.server as unknown as SyncedEntityBase
  const base = (await db.bases.get([entry.entity, entry.id]))?.record ?? null
  await db.outbox.where('[entity+id]').equals([entry.entity, entry.id]).delete()
  await db.bases.put(serverBase(entry.entity, result.server))
  const local = await entityTable(db, entry.entity).get(entry.id)
  if (!local) {
    await entityTable(db, entry.entity).put(server)
    return
  }
  const plan = planConflict({
    entity: entry.entity,
    local,
    server,
    base,
    localLinks: entry.entity === 'notes' ? await liveLinksOf(db, entry.id) : [],
    now: context.now,
    newId: context.newId,
    copyTitle: context.copyTitle,
  })
  await storeConflictPlan(context, entry, plan)
}

type Handler<R> = (context: ResultContext, entry: FrozenEntry, result: R) => Promise<void>

const handlers: { [S in SyncMutationResult['status']]: Handler<Extract<SyncMutationResult, { status: S }>> } = {
  accepted: applyAccepted,
  rejected: applyRejected,
  conflict: applyConflict,
}

async function applyResult(context: ResultContext, entry: FrozenEntry, result: SyncMutationResult) {
  const handler = handlers[result.status] as Handler<SyncMutationResult>
  await handler(context, entry, result)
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
  await db.transaction('rw', syncTables(db), async () => {
    const frozen = await frozenByMutation(db)
    for (const result of results) {
      const entry = frozen.get(result.mutation_id)
      if (entry) await applyResult(context, entry, result)
    }
  })
}
