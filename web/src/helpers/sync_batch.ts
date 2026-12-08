import type { SyncEntity, SyncMutation, SyncedEntityBase } from '@calepin/shared'
import type { OutboxEntry } from '@/db/database'
import { buildMutation, entityKey } from './outbox'

/**
 * Batch preparation of a push (docs/sync-protocol.md "File d'attente").
 * Pure: the engine reads the outbox and the records, then stores the plan.
 */
export interface BatchInput {
  /** Outbox entries, in `seq` order. */
  entries: readonly OutboxEntry[]
  /** Current local records, by `entityKey`. */
  records: ReadonlyMap<string, SyncedEntityBase>
  limit: number
}

export interface BatchPlan {
  /** Mutations to send, in order. */
  mutations: SyncMutation[]
  /** Entries frozen by this batch, now carrying their payload. */
  freeze: OutboxEntry[]
  /** Entries merged into another one, or with nothing to send. */
  drop: number[]
}

interface EntityGroup {
  entity: SyncEntity
  /** First entry of the entity (in `seq` order), then the others. */
  first: OutboxEntry
  entries: OutboxEntry[]
  record: SyncedEntityBase | undefined
}

/** Order in which new entities are created, so references exist first. */
const creationRank: Record<SyncEntity, number> = {
  notebooks: 0,
  tags: 1,
  templates: 1,
  notes: 2,
  note_tags: 3,
}

const emptyPlan = (): BatchPlan => ({ mutations: [], freeze: [], drop: [] })

function seqOf(entry: OutboxEntry): number {
  return entry.seq ?? 0
}

function groupEntries(input: BatchInput): EntityGroup[] {
  const grouped = Map.groupBy(input.entries, (entry) => entityKey(entry.entity, entry.id))
  return [...grouped].flatMap(([key, entries]) => {
    const [first] = entries
    return first ? [{ entity: first.entity, first, entries, record: input.records.get(key) }] : []
  })
}

const isFrozen = (group: EntityGroup) => group.entries.some((entry) => entry.payload !== undefined)
const isCreation = (group: EntityGroup) => group.record?.revision === 0

/**
 * Nesting depth of a notebook among the notebooks being created, so a new
 * parent is created before its new children.
 */
export function creationDepth(record: SyncedEntityBase | undefined, records: ReadonlyMap<string, SyncedEntityBase>): number {
  const visited = new Set<string>()
  let parentId = (record as { parent_id?: string | null } | undefined)?.parent_id ?? null
  while (parentId !== null && !visited.has(parentId)) {
    const parent = records.get(entityKey('notebooks', parentId))
    if (!parent || parent.revision !== 0) break
    visited.add(parentId)
    parentId = (parent as { parent_id?: string | null }).parent_id ?? null
  }
  return visited.size
}

/**
 * Push order: frozen payloads first (re-sent as they were), then creations
 * by dependency (notebooks by depth, tags, notes, note-tag links), then
 * other changes in outbox order.
 */
export function compareGroups(records: ReadonlyMap<string, SyncedEntityBase>) {
  const sortKey = (group: EntityGroup): number[] => {
    const firstSeq = seqOf(group.first)
    if (isFrozen(group)) return [0, 0, 0, firstSeq]
    if (!isCreation(group)) return [2, 0, 0, firstSeq]
    return [1, creationRank[group.entity], creationDepth(group.record, records), firstSeq]
  }
  return (a: EntityGroup, b: EntityGroup): number => {
    const [left, right] = [sortKey(a), sortKey(b)]
    return left.map((value, index) => value - (right[index] ?? 0)).find((diff) => diff !== 0) ?? 0
  }
}

/**
 * Plan of one entity: frozen entries go as they are (later unfrozen ones
 * wait for the next batch, they need the new revision); otherwise its
 * unfrozen entries collapse into the first one, frozen with the current
 * record. A never-synced deleted entity has nothing to send.
 */
export function planGroup(group: EntityGroup): BatchPlan {
  const seqs = group.entries.map(seqOf)
  if (isFrozen(group)) {
    const mutations = group.entries.flatMap((entry) => (entry.payload ? [entry.payload] : []))
    return { ...emptyPlan(), mutations }
  }
  const { record } = group
  const nothingToSend = !record || (record.revision === 0 && record.deleted_at !== null)
  if (nothingToSend) return { ...emptyPlan(), drop: seqs }
  const payload = buildMutation(group.entity, record, group.first.mutation_id)
  return { mutations: [payload], freeze: [{ ...group.first, payload }], drop: seqs.slice(1) }
}

function mergePlans(plans: readonly BatchPlan[]): BatchPlan {
  return {
    mutations: plans.flatMap((plan) => plan.mutations),
    freeze: plans.flatMap((plan) => plan.freeze),
    drop: plans.flatMap((plan) => plan.drop),
  }
}

/**
 * Plans in order while their mutations fit in `limit`; stops at the first
 * one that does not (order matters: later plans may depend on it).
 */
export function takeWithinLimit(plans: readonly BatchPlan[], limit: number): BatchPlan[] {
  const taken: BatchPlan[] = []
  let count = 0
  for (const plan of plans) {
    count += plan.mutations.length
    if (count > limit) break
    taken.push(plan)
  }
  return taken
}

/**
 * Prepares the next push: at most `limit` mutations, one per entity.
 */
export function prepareBatch(input: BatchInput): BatchPlan {
  const plans = groupEntries(input).toSorted(compareGroups(input.records)).map(planGroup)
  return mergePlans(takeWithinLimit(plans, input.limit))
}
