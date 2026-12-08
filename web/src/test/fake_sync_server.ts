import type {
  SyncEntity,
  SyncMutation,
  SyncMutationResult,
  SyncPullResponse,
  SyncPushResponse,
} from '@calepin/shared'
import { ApiError } from '@/api/errors'
import type { SyncTransport } from '@/api/sync'

type Row = Record<string, unknown> & { id: string; revision: number; sync_seq: number; deleted_at: string | null }

/** References checked like the server does (`rejected` / `invalid`). */
const references: Partial<Record<SyncEntity, [field: string, target: SyncEntity][]>> = {
  notebooks: [['parent_id', 'notebooks']],
  notes: [['notebook_id', 'notebooks']],
  note_tags: [
    ['note_id', 'notes'],
    ['tag_id', 'tags'],
  ],
}

const serverUserId = 'server-user'

/**
 * In-memory server of one user implementing docs/sync-protocol.md
 * ("Poussée", "Tirage"): idempotent mutations, revision check, conflicts,
 * `not_found`, `invalid` references and `duplicate` tag names.
 */
export class FakeSyncServer {
  private readonly rows = new Map<string, Row>()
  private readonly answered = new Map<string, SyncMutationResult>()
  private seq = 0

  push(mutations: readonly SyncMutation[]): SyncPushResponse {
    return { results: mutations.map((mutation) => this.answer(mutation)) }
  }

  pull(since: number, limit: number): SyncPullResponse {
    const newer = [...this.rows.entries()]
      .filter(([, row]) => row.sync_seq > since)
      .toSorted(([, a], [, b]) => a.sync_seq - b.sync_seq)
    const page = newer.slice(0, limit)
    return {
      changes: page.map(([key, row]) => ({ entity: key.split(':')[0] as SyncEntity, data: { ...row } })),
      next_seq: page.at(-1)?.[1].sync_seq ?? since,
      has_more: newer.length > limit,
    }
  }

  /** A change written by another device (or an agent). */
  write(entity: SyncEntity, data: Record<string, unknown> & { id: string }): Row {
    const current = this.rows.get(`${entity}:${data.id}`)
    const row: Row = {
      deleted_at: null,
      ...current,
      ...data,
      user_id: serverUserId,
      revision: (current?.revision ?? 0) + 1,
      sync_seq: ++this.seq,
    }
    this.rows.set(`${entity}:${data.id}`, row)
    return row
  }

  row(entity: SyncEntity, id: string): Row | undefined {
    return this.rows.get(`${entity}:${id}`)
  }

  all(entity: SyncEntity): Row[] {
    return [...this.rows.entries()].filter(([key]) => key.startsWith(`${entity}:`)).map(([, row]) => row)
  }

  private answer(mutation: SyncMutation): SyncMutationResult {
    const known = this.answered.get(mutation.mutation_id)
    if (known) return known
    const result = this.decide(mutation)
    this.answered.set(mutation.mutation_id, result)
    return result
  }

  private decide(mutation: SyncMutation): SyncMutationResult {
    const { mutation_id } = mutation
    const current = this.row(mutation.entity, mutation.id)
    const isNew = mutation.base_revision === 0 || mutation.base_revision === null
    if (!current && !isNew) return { mutation_id, status: 'rejected', reason: 'not_found' }
    if (current && current.revision !== mutation.base_revision) {
      return { mutation_id, status: 'conflict', server: { ...current } }
    }
    if (!this.referencesExist(mutation)) return { mutation_id, status: 'rejected', reason: 'invalid' }
    const duplicate = this.duplicateTag(mutation)
    if (duplicate) return { mutation_id, status: 'rejected', reason: 'duplicate', server: { ...duplicate } }
    const deletedAt = mutation.op === 'delete' ? (mutation.data.deleted_at ?? new Date().toISOString()) : null
    const row = this.write(mutation.entity, { ...mutation.data, id: mutation.id, deleted_at: deletedAt })
    return { mutation_id, status: 'accepted', revision: row.revision, sync_seq: row.sync_seq }
  }

  private referencesExist(mutation: SyncMutation): boolean {
    return (references[mutation.entity] ?? []).every(([field, target]) => {
      const value = mutation.data[field]
      return value === null || value === undefined || this.rows.has(`${target}:${String(value)}`)
    })
  }

  private duplicateTag(mutation: SyncMutation): Row | undefined {
    if (mutation.entity !== 'tags' || mutation.op === 'delete') return undefined
    const name = String(mutation.data.name).toLowerCase()
    return this.all('tags').find(
      (tag) => tag.id !== mutation.id && tag.deleted_at === null && String(tag.name).toLowerCase() === name
    )
  }
}

/**
 * How the next request fails: `before` the server sees it (network
 * down), `after` it applied it (answer lost), or an HTTP status.
 */
export type Fault = 'before' | 'after' | number

/**
 * Transport to a fake server, with injectable faults and an optional gate
 * holding requests (to observe a running cycle).
 */
export class FakeTransport implements SyncTransport {
  readonly faults: Fault[] = []
  pushCalls: SyncMutation[][] = []
  pullCalls = 0
  gate: Promise<void> | null = null

  constructor(readonly server: FakeSyncServer) {}

  async push(mutations: SyncMutation[]): Promise<SyncPushResponse> {
    this.pushCalls.push(mutations)
    return this.call(() => this.server.push(structuredClone(mutations)))
  }

  async pull(since: number, limit: number): Promise<SyncPullResponse> {
    this.pullCalls += 1
    return this.call(() => this.server.pull(since, limit))
  }

  private async call<T>(handle: () => T): Promise<T> {
    if (this.gate) await this.gate
    const fault = this.faults.shift()
    if (typeof fault === 'number') throw new ApiError(fault, fault === 401 ? 'E_UNAUTHORIZED_ACCESS' : 'E_UNKNOWN')
    if (fault === 'before') throw new ApiError(0, 'E_NETWORK')
    const response = structuredClone(handle())
    if (fault === 'after') throw new ApiError(0, 'E_NETWORK')
    return response
  }
}
