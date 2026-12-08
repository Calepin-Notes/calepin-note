import type { SyncChange, SyncEntity } from '@calepin/shared'
import type { BaseEntry } from '@/db/database'
import { entityKey } from './outbox'
import { serverBase } from './sync_results'

export interface PullPlan {
  /** Server versions to store, by table. */
  records: Map<SyncEntity, Record<string, unknown>[]>
  bases: BaseEntry[]
  /** Changes left aside: the entity has a pending local write. */
  skipped: number
}

/**
 * How a pulled page is applied (docs/sync-protocol.md "Appliquer un
 * tirage"): an entity still in the outbox keeps its local version and its
 * base (the conflict is handled by the push); the others take the server
 * version, which also becomes their base.
 */
export function planPull(changes: readonly SyncChange[], pendingKeys: ReadonlySet<string>): PullPlan {
  const applied = changes.filter((change) => !pendingKeys.has(entityKey(change.entity, String(change.data.id))))
  const grouped = Map.groupBy(applied, (change) => change.entity)
  return {
    records: new Map([...grouped].map(([entity, items]) => [entity, items.map((item) => item.data)])),
    bases: applied.map((change) => serverBase(change.entity, change.data)),
    skipped: changes.length - applied.length,
  }
}
