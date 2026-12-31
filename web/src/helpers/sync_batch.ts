import type { SyncEntity, SyncMutation, SyncedEntityBase } from '@calepin/shared'
import type { OutboxEntry } from '@/db/database'
import { buildMutation, entityKey } from './outbox'
import { loggedTaskChecks, mergeTaskLogs } from './task_log'

/**
 * Batch preparation of a push (docs/sync-protocol.md "File d'attente" and
 * "Ordre d'envoi"). Pure: the engine reads the outbox and the records the
 * plan asks for, then stores the plan.
 *
 * Order:
 * 1. frozen payloads, in the order they were first sent (`send_order`);
 * 2. every other entity in outbox order (first entry of the entity), each
 *    preceded by the pending creations it references (a new parent
 *    notebook, the new notebook of a note, the new note and tag of a link),
 *    hoisted recursively.
 *
 * Outbox order keeps a deletion or a rename before the creation that reuses
 * its name or its note-tag pair (the user could only make the second after
 * the first), and hoisting creates a referenced entity before its first use.
 */
export interface BatchInput {
  /** Outbox entries, in `seq` order. */
  entries: readonly OutboxEntry[]
  /**
   * Local records loaded so far, by `entityKey`; `null` when the record
   * does not exist. A key absent from the map was not loaded yet.
   */
  records: ReadonlyMap<string, SyncedEntityBase | null>
  /** Most mutations in the batch. */
  limit: number
  /** Largest serialized batch, in bytes (at least one mutation is taken). */
  maxBytes: number
}

export interface BatchPlan {
  /** Mutations to send, in order. */
  mutations: SyncMutation[]
  /** Entries frozen by this batch, now carrying their payload. */
  freeze: OutboxEntry[]
  /** Entries merged into another one, or with nothing to send. */
  drop: number[]
}

/** Either the plan, or the records to load before planning again. */
export type BatchStep = { plan: BatchPlan; missing: [] } | { plan: null; missing: string[] }

export interface EntityGroup {
  key: string
  entity: SyncEntity
  id: string
  /** Entries of the entity, in `seq` order. */
  entries: OutboxEntry[]
}

/** Reference fields of each entity, with the entity they point to. */
const referenceFields: Record<SyncEntity, readonly (readonly [field: string, target: SyncEntity])[]> = {
  notebooks: [['parent_id', 'notebooks']],
  notes: [['notebook_id', 'notebooks']],
  tags: [],
  note_tags: [
    ['note_id', 'notes'],
    ['tag_id', 'tags'],
  ],
  templates: [],
  assistant_prompts: [],
}

/** Bytes of `{"mutations":[]}` around the mutations. */
const envelopeBytes = 16
const encoder = new TextEncoder()

const emptyPlan = (): BatchPlan => ({ mutations: [], freeze: [], drop: [] })

function seqOf(entry: OutboxEntry): number {
  return entry.seq ?? 0
}

/** Bytes of a mutation inside the push body (with its separating comma). */
export function mutationBytes(mutation: SyncMutation): number {
  return encoder.encode(JSON.stringify(mutation)).length + 1
}

/** Keys of the entities a record references (`notebooks:<id>`…). */
export function referencedKeys(entity: SyncEntity, data: Record<string, unknown>): string[] {
  return referenceFields[entity].flatMap(([field, target]) => {
    const value = data[field]
    return typeof value === 'string' ? [entityKey(target, value)] : []
  })
}

export function groupEntries(entries: readonly OutboxEntry[]): EntityGroup[] {
  const grouped = Map.groupBy(entries, (entry) => entityKey(entry.entity, entry.id))
  return [...grouped].flatMap(([key, items]) => {
    const [first] = items
    return first ? [{ key, entity: first.entity, id: first.id, entries: items }] : []
  })
}

export const isFrozen = (group: EntityGroup) => group.entries.some((entry) => entry.payload !== undefined)

function sendOrderOf(group: EntityGroup): number {
  const orders = group.entries.flatMap((entry) => (entry.send_order === undefined ? [] : [entry.send_order]))
  return orders.length > 0 ? Math.min(...orders) : Number.MAX_SAFE_INTEGER
}

/** Frozen groups in their original send order, then the others in outbox order. */
export function orderGroups(groups: readonly EntityGroup[]): EntityGroup[] {
  const firstSeq = (group: EntityGroup) => seqOf(group.entries[0] as OutboxEntry)
  const frozen = groups
    .filter(isFrozen)
    .toSorted((a, b) => sendOrderOf(a) - sendOrderOf(b) || firstSeq(a) - firstSeq(b))
  const others = groups.filter((group) => !isFrozen(group)).toSorted((a, b) => firstSeq(a) - firstSeq(b))
  return [...frozen, ...others]
}

/** A record the server has never accepted, still alive: sending it creates it. */
export function isPendingCreation(record: SyncedEntityBase | null | undefined): boolean {
  return record !== null && record !== undefined && record.revision === 0 && record.deleted_at === null
}

/**
 * Plan of one entity: frozen entries go as they are (later unfrozen ones
 * wait for the next batch, they need the new revision); otherwise its
 * unfrozen entries collapse into the first one, frozen with the current
 * record. A never-synced deleted entity has nothing to send.
 */
export function planGroup(group: EntityGroup, record: SyncedEntityBase | null): BatchPlan {
  const seqs = group.entries.map(seqOf)
  if (isFrozen(group)) {
    const mutations = group.entries.flatMap((entry) => (entry.payload ? [entry.payload] : []))
    return { ...emptyPlan(), mutations }
  }
  const nothingToSend = !record || (record.revision === 0 && record.deleted_at !== null)
  if (nothingToSend) return { ...emptyPlan(), drop: seqs }
  const first = group.entries[0] as OutboxEntry
  const payload = buildMutation(group.entity, record, first.mutation_id)
  const frozen = group.entity === 'notes' ? withTaskChecks(group, first, payload) : { ...first, payload }
  return { mutations: [frozen.payload], freeze: [frozen], drop: seqs.slice(1) }
}

/** The frozen entry of a note, with the tasks checked by all its entries when they are known. */
function withTaskChecks(
  group: EntityGroup,
  first: OutboxEntry,
  payload: SyncMutation
): OutboxEntry & { payload: SyncMutation } {
  const log = mergeTaskLogs(group.entries)
  if (!log || payload.op === 'delete') return { ...first, payload }
  return { ...first, task_log: log, payload: { ...payload, task_checks: loggedTaskChecks(log) } }
}

/** Mutable state of one planning pass. */
interface Walk {
  input: BatchInput
  byKey: Map<string, EntityGroup>
  /** Groups placed in the batch (or found not to fit), in order. */
  placed: Set<string>
  plans: BatchPlan[]
  count: number
  bytes: number
  full: boolean
}

/**
 * Unfrozen groups to send for `group`: its pending creations first
 * (recursively), then itself. `missing` lists records to load first.
 */
function chainOf(
  walk: Walk,
  group: EntityGroup,
  visiting = new Set<string>()
): { chain: EntityGroup[]; missing: string[] } {
  const record = walk.input.records.get(group.key)
  if (record === undefined) return { chain: [], missing: [group.key] }
  visiting.add(group.key)
  const dependencies = record
    ? referencedKeys(group.entity, record as unknown as Record<string, unknown>)
    : []
  const parts = dependencies.flatMap((key) => {
    const target = walk.byKey.get(key)
    if (!target || isFrozen(target) || walk.placed.has(key) || visiting.has(key)) return []
    const targetRecord = walk.input.records.get(key)
    if (targetRecord === undefined) return [{ chain: [], missing: [key] }]
    return isPendingCreation(targetRecord) ? [chainOf(walk, target, visiting)] : []
  })
  const missing = parts.flatMap((part) => part.missing)
  if (missing.length > 0) return { chain: [], missing }
  return { chain: [...parts.flatMap((part) => part.chain), group], missing: [] }
}

/** Adds a plan unless it overflows the batch; the first plan always fits. */
function place(walk: Walk, plan: BatchPlan): boolean {
  const bytes = plan.mutations.reduce((total, mutation) => total + mutationBytes(mutation), 0)
  const count = walk.count + plan.mutations.length
  const overflows = count > walk.input.limit || walk.bytes + bytes > walk.input.maxBytes
  if (overflows && walk.count > 0) {
    walk.full = true
    return false
  }
  walk.plans.push(plan)
  walk.count = count
  walk.bytes += bytes
  return true
}

function placeChain(walk: Walk, chain: readonly EntityGroup[]): void {
  for (const group of chain) {
    if (walk.placed.has(group.key)) continue
    if (!place(walk, planGroup(group, walk.input.records.get(group.key) ?? null))) return
    walk.placed.add(group.key)
  }
}

/** Keys of the next `limit` groups whose record is not loaded yet, from `start`. */
function nextUnloaded(walk: Walk, ordered: readonly EntityGroup[], start: number): string[] {
  return ordered
    .slice(start)
    .filter((group) => !isFrozen(group) && !walk.input.records.has(group.key))
    .slice(0, walk.input.limit)
    .map((group) => group.key)
}

function mergePlans(plans: readonly BatchPlan[]): BatchPlan {
  return {
    mutations: plans.flatMap((plan) => plan.mutations),
    freeze: plans.flatMap((plan) => plan.freeze),
    drop: plans.flatMap((plan) => plan.drop),
  }
}

/** Numbers the newly frozen entries after those already frozen. */
function withSendOrder(plan: BatchPlan, entries: readonly OutboxEntry[]): BatchPlan {
  const start = Math.max(-1, ...entries.map((entry) => entry.send_order ?? -1)) + 1
  return { ...plan, freeze: plan.freeze.map((entry, index) => ({ ...entry, send_order: start + index })) }
}

/**
 * Plans the next push (at most `limit` mutations and `maxBytes` bytes, one
 * mutation per entity), or asks for the records it still needs: those of
 * the next groups in order and of the creations they reference. Only the
 * records of the selected groups are ever needed, not the whole outbox's.
 */
export function prepareBatch(input: BatchInput): BatchStep {
  const ordered = orderGroups(groupEntries(input.entries))
  const walk: Walk = {
    input,
    byKey: new Map(ordered.map((group) => [group.key, group])),
    placed: new Set(),
    plans: [],
    count: 0,
    bytes: envelopeBytes,
    full: false,
  }
  for (const [index, group] of ordered.entries()) {
    if (walk.full) break
    if (walk.placed.has(group.key)) continue
    if (isFrozen(group)) {
      if (place(walk, planGroup(group, null))) walk.placed.add(group.key)
      continue
    }
    const { chain, missing } = chainOf(walk, group)
    if (missing.length > 0) {
      return { plan: null, missing: [...new Set([...missing, ...nextUnloaded(walk, ordered, index)])] }
    }
    placeChain(walk, chain)
  }
  return { plan: withSendOrder(mergePlans(walk.plans), input.entries), missing: [] }
}
