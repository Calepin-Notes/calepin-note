import { DateTime } from 'luxon'
import { activityHistoryDays, countNewlyCheckedTasks } from '@calepin/shared'
import type { TaskCheck, TaskChecksResponse } from '@calepin/shared'
import { toIsoDateTime } from '#helpers/iso_date_time'
import type { ScannedRevision, TaskCheckScan } from '#types/stats'

/**
 * How far before now a `since` in the future is brought back. A revision is
 * stamped before its transaction commits: one stamped just before the call
 * may still be invisible to it. Far longer than a write transaction lasts.
 */
export const futureSinceMargin = { minutes: 5 } as const

/**
 * Instant a task check scan starts from: `since`, never before the start of
 * the history window (`activityHistoryDays` before `now`). A missing `since`
 * means the whole window. One in the future (another server instance ahead
 * of this one, or a forged request) is brought back to `futureSinceMargin`
 * before `now`, so that the cursor answered to the client never runs ahead
 * of the revisions still to be written or committed. Entries answered twice
 * are harmless: the client stores them by id.
 */
export function taskChecksLowerBound(since: DateTime | null, now: DateTime): DateTime {
  const floor = now.minus({ days: activityHistoryDays })
  if (!since) {
    return floor
  }
  return since > now ? now.minus(futureSinceMargin) : DateTime.max(since, floor)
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
// Why a cursor on `created_at` skips nothing: a revision is only written by
// `EntityWriteService` (`recordRevision`), which stamps `created_at` with
// the clock of the server inside `EntityWriteService.transaction()`, that is
// once the per-user advisory lock is held, and the lock is kept until the
// commit. The revisions of one account are thus stamped and committed one
// at a time: none can commit later with an earlier `created_at` than one
// already scanned (an equal one is covered by the inclusive `since`). This
// holds as far as that clock does not step back, across server instances
// included; the cursor has no other protection.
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
