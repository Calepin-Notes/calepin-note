import { DateTime } from 'luxon'
import { activityHistoryDays, countNewlyCheckedTasks, maxLoggedTaskChecks } from '@calepin/shared'
import type { LoggedTaskChecks, TaskChecksResponse } from '@calepin/shared'
import { toIsoDateTime } from '#helpers/iso_date_time'
import type {
  DatedTaskChecks,
  ScannedTaskCheck,
  TaskCheckScan,
  TaskCheckSource,
} from '#types/stats'

/**
 * Clock step or gap between server instances that a scan makes up for, and
 * how far a cursor is brought back: before the last entry read once
 * nothing is left, before now when `since` is in the future. An
 * entry is also stamped before its transaction commits: the margin is
 * far longer than a write transaction lasts.
 */
export const clockMargin = { minutes: 5 } as const

/**
 * Instant a task check scan starts from: `since`, never before the start of
 * the history window (`activityHistoryDays` before `now`). A missing `since`
 * means the whole window. One in the future (another server instance ahead
 * of this one, or a forged request) is brought back to `clockMargin`
 * before `now`, so that the cursor answered to the client never runs ahead
 * of the entries still to be written or committed. Entries answered twice
 * are harmless: the client stores them by id.
 */
export function taskChecksLowerBound(since: DateTime | null, now: DateTime): DateTime {
  const floor = now.minus({ days: activityHistoryDays })
  if (!since) {
    return floor
  }
  return since > now ? now.minus(clockMargin) : DateTime.max(since, floor)
}

/** Most tasks one entry of a device may claim; no note comes close. */
const maxChecksAtOnce = 10_000

function isLoggedEntry(value: unknown): value is LoggedTaskChecks {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { at, count } = value as Record<string, unknown>
  const isDate = typeof at === 'string' && DateTime.fromISO(at).isValid
  return isDate && Number.isInteger(count) && Number(count) >= 1 && Number(count) <= maxChecksAtOnce
}

/**
 * `task_checks` of a pushed mutation, or undefined when it is missing or
 * malformed. Statistics never cost the user a note: a bad value is ignored
 * and the bodies are compared instead, the mutation is not refused for it.
 */
export function parseLoggedTaskChecks(value: unknown): LoggedTaskChecks[] | undefined {
  const isLog =
    Array.isArray(value) && value.length <= maxLoggedTaskChecks && value.every(isLoggedEntry)
  return isLog ? value.map(({ at, count }) => ({ at, count })) : undefined
}

/**
 * A device's date the server can believe: within the history window and
 * not in the future. Otherwise its clock is wrong, and `now` (when the
 * change was received) is the closest known date.
 */
function believableDate(at: string, now: DateTime): DateTime {
  const date = DateTime.fromISO(at)
  const isBelievable = date <= now && date >= now.minus({ days: activityHistoryDays })
  return isBelievable ? date : now
}

/**
 * Tasks checked by an accepted change of a note. The device tells when; a
 * client that does not (older than issue #119) has its bodies compared, the
 * tasks dated `now`. A new note without a log counts nothing: when its
 * tasks were checked is unknown.
 */
export function datedTaskChecks(source: TaskCheckSource, now: DateTime): DatedTaskChecks[] {
  if (source.logged) {
    return source.logged.map(({ at, count }) => ({ checkedAt: believableDate(at, now), count }))
  }
  const count = source.before === null ? 0 : countNewlyCheckedTasks(source.before, source.after)
  return count > 0 ? [{ checkedAt: now, count }] : []
}

/**
 * Cursor of the next call.
 *
 * - **More pages are waiting**: the instant of the last entry read,
 *   without a margin, so that pages always advance. `since` is inclusive:
 *   entries sharing that instant are sent again, never skipped. Only when
 *   one instant fills a whole page would that cursor stop advancing: it
 *   then moves one millisecond past it (the rest of that instant is
 *   skipped, which takes more than a page of entries received in the same
 *   millisecond from one account).
 * - **Nothing is left**: `clockMargin` before the last entry read. The
 *   next refresh reads that stretch again and finds the entries stamped
 *   there since. The cursor hangs on an entry, not on `since`: asking
 *   again without a new entry answers the same cursor.
 */
// The entries of one account are stamped and committed one at a time:
// `EntityWriteService` (`recordTaskChecks`) reads the clock of the server once
// the per-user advisory lock is held, and keeps the lock until the commit.
// With a clock that never steps back, a cursor on `created_at` would skip
// nothing. The margin covers a clock that does, or an instance behind
// another, by up to `clockMargin`; an entry stamped earlier still is
// missing from the statistics (the note itself is not affected).
function nextSince(scanned: readonly ScannedTaskCheck[], hasMore: boolean, lowerBound: DateTime) {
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
 * Builds the answer of a task check scan from the entries read, in the
 * order received, one more than `pageSize` when more are waiting.
 * `next_since` comes from the last one (`nextSince`), or is the lower bound
 * when there was none.
 */
export function taskChecksPage(
  rows: readonly ScannedTaskCheck[],
  scan: TaskCheckScan
): TaskChecksResponse {
  const scanned = rows.slice(0, scan.pageSize)
  const hasMore = rows.length > scan.pageSize
  return {
    checks: scanned.map(({ id, noteId, checkedAt, count }) => ({
      id,
      note_id: noteId,
      at: toIsoDateTime(checkedAt),
      count,
    })),
    next_since: toIsoDateTime(nextSince(scanned, hasMore, scan.lowerBound)),
    has_more: hasMore,
  }
}
