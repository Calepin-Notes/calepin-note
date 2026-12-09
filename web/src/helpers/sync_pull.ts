import {
  agentActivityRetentionDays,
  isSyncEntity,
  type AgentActivity,
  type SyncChange,
  type SyncEntity,
} from '@calepin/shared'
import type { BaseEntry } from '@/db/database'
import { entityKey } from './outbox'
import { serverBase } from './sync_results'

export interface PullPlan {
  /** Server versions to store, by table. */
  records: Map<SyncEntity, Record<string, unknown>[]>
  bases: BaseEntry[]
  /** Changes left aside: the entity has a pending local write. */
  skipped: number
  /** Agent activity rows: stored as they come, never pushed nor merged. */
  activity: AgentActivity[]
}

/**
 * How a pulled page is applied (docs/sync-protocol.md "Appliquer un
 * tirage"): an entity still in the outbox keeps its local version and its
 * base (the conflict is handled by the push); the others take the server
 * version, which also becomes their base.
 */
export function planPull(changes: readonly SyncChange[], pendingKeys: ReadonlySet<string>): PullPlan {
  const synced = changes.flatMap((change) =>
    isSyncEntity(change.entity) ? [{ ...change, entity: change.entity }] : []
  )
  const applied = synced.filter(
    (change) => !pendingKeys.has(entityKey(change.entity, String(change.data.id)))
  )
  const grouped = Map.groupBy(applied, (change) => change.entity)
  return {
    records: new Map([...grouped].map(([entity, items]) => [entity, items.map((item) => item.data)])),
    bases: applied.map((change) => serverBase(change.entity, change.data)),
    skipped: synced.length - applied.length,
    activity: changes
      .filter((change) => change.entity === 'agent_activity')
      .map((change) => change.data as unknown as AgentActivity),
  }
}

/**
 * Oldest `created_at` of the agent activity kept on the device: the
 * server's retention window, so that both purge the same rows.
 */
export function activityCutoff(now: Date): string {
  return new Date(now.getTime() - agentActivityRetentionDays * 24 * 60 * 60 * 1000).toISOString()
}
