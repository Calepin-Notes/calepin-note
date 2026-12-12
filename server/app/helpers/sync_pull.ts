import {
  pulledEntities,
  pullOnlyEntities,
  type PullOnlyEntity,
  type PulledEntity,
} from '@calepin/shared'

export interface PulledChange<Row extends { syncSeq: number }> {
  entity: PulledEntity
  row: Row
}

export interface PullPage<Row extends { syncSeq: number }> {
  changes: PulledChange<Row>[]
  nextSeq: number
  hasMore: boolean
}

/**
 * Merges the per-table pages of a pull. Each table page must hold at most
 * `limit + 1` rows after `since`, in sync_seq order: there are more changes
 * exactly when the merged list is longer than `limit`.
 */
export function mergePullPages<Row extends { syncSeq: number }>(
  pages: PulledChange<Row>[][],
  cursor: { since: number; limit: number }
): PullPage<Row> {
  const merged = pages.flat().sort((a, b) => a.row.syncSeq - b.row.syncSeq)
  const changes = merged.slice(0, cursor.limit)
  return {
    changes,
    nextSeq: changes.at(-1)?.row.syncSeq ?? cursor.since,
    hasMore: merged.length > cursor.limit,
  }
}

/** Which pull-only tables a client asked for. */
export interface PullOptions {
  includeActivity: boolean
  includeAttachments: boolean
  includeShares: boolean
}

/**
 * Tables a pull reads: the pull-only ones (agent activity, attachments, public links)
 * only when the client asked for them, so that a client built before they
 * existed never receives rows for a table it does not have.
 */
export function entitiesToPull(options: PullOptions): readonly PulledEntity[] {
  const optional: Record<PullOnlyEntity, boolean> = {
    agent_activity: options.includeActivity,
    attachments: options.includeAttachments,
    shared_notes: options.includeShares,
  }
  return pulledEntities.filter((entity) => !isPullOnlyEntity(entity) || optional[entity])
}

function isPullOnlyEntity(entity: PulledEntity): entity is PullOnlyEntity {
  return (pullOnlyEntities as readonly string[]).includes(entity)
}
