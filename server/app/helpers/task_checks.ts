import { DateTime } from 'luxon'
import { activityHistoryDays, countNewlyCheckedTasks } from '@calepin/shared'
import type { TaskCheck, TaskChecksResponse } from '@calepin/shared'
import { toIsoDateTime } from '#helpers/iso_date_time'
import type { ScannedRevision, TaskCheckScan } from '#types/stats'

/**
 * Clock step or gap between server instances that a scan makes up for, and
 * how far a cursor is brought back: before the last revision scanned once
 * nothing is left to read, before now when `since` is in the future. A
 * revision is also stamped before its transaction commits: the margin is
 * far longer than a write transaction lasts.
 */
export const clockMargin = { minutes: 5 } as const

/**
 * Instant a task check scan starts from: `since`, never before the start of
 * the history window (`activityHistoryDays` before `now`). A missing `since`
 * means the whole window. One in the future (another server instance ahead
 * of this one, or a forged request) is brought back to `clockMargin`
 * before `now`, so that the cursor answered to the client never runs ahead
 * of the revisions still to be written or committed. Entries answered twice
 * are harmless: the client stores them by id.
 */
export function taskChecksLowerBound(since: DateTime | null, now: DateTime): DateTime {
  const floor = now.minus({ days: activityHistoryDays })
  if (!since) {
    return floor
  }
  return since > now ? now.minus(clockMargin) : DateTime.max(since, floor)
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
 * Cursor of the next call.
 *
 * - **More pages are waiting**: the instant of the last scanned revision,
 *   without a margin, so that pages always advance. `since` is inclusive:
 *   revisions sharing that instant are sent again, never skipped. Only when
 *   one instant fills a whole page would that cursor stop advancing: it
 *   then moves one millisecond past it (the rest of that instant is
 *   skipped, which takes more than a page of revisions written in the same
 *   millisecond by one account).
 * - **Nothing is left**: `clockMargin` before the last scanned revision. The
 *   next refresh reads that stretch again and finds the revisions stamped
 *   there since. The cursor hangs on a revision, not on `since`: asking
 *   again without a new revision answers the same cursor.
 */
// The revisions of one account are stamped and committed one at a time:
// `EntityWriteService` (`recordRevision`) reads the clock of the server once
// the per-user advisory lock is held, and keeps the lock until the commit.
// With a clock that never steps back, a cursor on `created_at` would skip
// nothing. The margin covers a clock that does, or an instance behind
// another, by up to `clockMargin`; a revision stamped earlier still is
// missing from the statistics (the note itself is not affected).
function nextSince(scanned: readonly ScannedRevision[], hasMore: boolean, lowerBound: DateTime) {
  const first = scanned.at(0)
  const last = scanned.at(-1)
  if (!first || !last) {
    return lowerBound
  }
  if (!hasMore) {
    return last.createdAt.minus(clockMargin)
  }
  const isStuck = last.createdAt.toMillis() === first.createdAt.toMillis()
  return isStuck ? last.createdAt.plus({ milliseconds: 1 }) : last.createdAt
}

/**
 * Builds the answer of a task check scan from the revisions read, oldest
 * first, one more than `pageSize` when more are waiting. Only revisions
 * that checked at least one task are listed; `next_since` comes from the last
 * revision scanned (`nextSince`), or is the lower bound when there was none.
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
