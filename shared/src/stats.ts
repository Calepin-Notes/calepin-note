/**
 * Contracts of the activity statistics (SPEC §8.4): notes created and tasks
 * checked over the last 52 weeks, with streaks. Notes created are counted on
 * the device from the local database; tasks checked are computed by the
 * server from the history of the notes, then kept on the device.
 */
import type { IsoDateTime, Uuid } from './entities.js'

/** Weeks shown by the activity statistics. */
export const activityWeeks = 52

/** Days of history the server looks at: the weeks shown plus the current one. */
export const activityHistoryDays = (activityWeeks + 1) * 7

/** Most task check entries returned by one call; the client asks again from `next_since`. */
export const maxTaskChecksPerPage = 5000

/** Tasks checked by one revision of a note. */
export interface TaskCheck {
  /** Id of the revision that checked the tasks. */
  id: Uuid
  /** When the revision was written. */
  at: IsoDateTime
  /** Number of tasks newly checked by this revision, at least 1. */
  count: number
}

/**
 * Answer of `GET /api/stats/task-checks?since=<IsoDateTime>`: the revisions
 * written at or after `since` (or over the whole history window) that checked at
 * least one task, oldest first.
 */
export interface TaskChecksResponse {
  checks: TaskCheck[]
  /**
   * Value of `since` for the next call, sent back unchanged. On the last page
   * it is a few minutes before the last revision read: entries already
   * received come again, to be stored by `id`.
   */
  next_since: IsoDateTime
  /** Whether more entries are waiting after `next_since`. */
  has_more: boolean
}
