import { pulledEntities, syncEntities, type PulledEntity } from '@calepin/shared'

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

/**
 * Tables a pull reads: the pull-only ones (agent activity) only when the
 * client asked for them, so that a client built before they existed never
 * receives rows for a table it does not have.
 */
export function entitiesToPull(includeActivity: boolean): readonly PulledEntity[] {
  return includeActivity ? pulledEntities : syncEntities
}
