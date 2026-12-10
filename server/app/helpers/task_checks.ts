import { DateTime } from 'luxon'
import { activityHistoryDays, countNewlyCheckedTasks } from '@calepin/shared'
import type { TaskCheck, TaskChecksResponse } from '@calepin/shared'
import { toIsoDateTime } from '#helpers/iso_date_time'
import type { ScannedRevision, TaskCheckScan } from '#types/stats'

/**
 * Instant a task check scan starts from: `since`, kept between the start of
 * the history window (`activityHistoryDays` before `now`) and `now`. A
 * missing `since` means the whole window; a future one is brought back to
 * `now`, so that the cursor answered to the client never runs ahead of the
 * revisions still to be written.
 */
export function taskChecksLowerBound(since: DateTime | null, now: DateTime): DateTime {
  const floor = now.minus({ days: activityHistoryDays })
  return DateTime.min(DateTime.max(since ?? floor, floor), now)
}

/**
 * Tasks newly checked by a revision. The oldest kept revision of a note has
 * no predecessor and counts nothing: what was checked before it is unknown.
 */
export function revisionTaskChecks(revision: ScannedRevision): number {
  if (revision.body === null || revision.previousBody === null) {
    return 0
  }
  return countNewlyCheckedTasks(revision.previousBody, revision.body)
}

/**
 * Cursor of the next call. `since` is inclusive, so the instant of the last
 * scanned revision is safe: revisions sharing it are sent again, never
 * skipped. Only when one instant fills a whole page would that cursor stop
 * advancing: it then moves one millisecond past it (the rest of that
 * instant is skipped, which takes more than a page of revisions written in
 * the same millisecond by one account).
 */
function nextSince(scanned: readonly ScannedRevision[], hasMore: boolean, lowerBound: DateTime) {
  const first = scanned.at(0)
  const last = scanned.at(-1)
  if (!first || !last) {
    return lowerBound
  }
  const isStuck = hasMore && last.createdAt.toMillis() === first.createdAt.toMillis()
  return isStuck ? last.createdAt.plus({ milliseconds: 1 }) : last.createdAt
}

/**
 * Builds the answer of a task check scan from the revisions read, oldest
 * first, one more than `pageSize` when more are waiting. Only revisions
 * that checked at least one task are listed; `next_since` is the instant of
 * the last revision scanned, or the lower bound when there was none.
 */
export function taskChecksPage(
  rows: readonly ScannedRevision[],
  scan: TaskCheckScan
): TaskChecksResponse {
  const scanned = rows.slice(0, scan.pageSize)
  const hasMore = rows.length > scan.pageSize
  const checks = scanned.flatMap((revision): TaskCheck[] => {
    const count = revisionTaskChecks(revision)
    return count > 0 ? [{ id: revision.id, at: toIsoDateTime(revision.createdAt), count }] : []
  })
  return {
    checks,
    next_since: toIsoDateTime(nextSince(scanned, hasMore, scan.lowerBound)),
    has_more: hasMore,
  }
}
