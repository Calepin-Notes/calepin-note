/**
 * Contracts of the activity statistics (SPEC §8.4): notes created and tasks
 * checked over the last 52 weeks, with streaks. Notes created are counted on
 * the device from the local database; tasks checked are recorded by the
 * server with each accepted change of a note, then kept on the device.
 */
import type { IsoDateTime, Uuid } from './entities.js'

/** Weeks shown by the activity statistics. */
export const activityWeeks = 52

/** Days of history the server looks at: the weeks shown plus the current one. */
export const activityHistoryDays = (activityWeeks + 1) * 7

/** Most task check entries returned by one call; the client asks again from `next_since`. */
export const maxTaskChecksPerPage = 5000

/** Tasks checked at one moment in a note. */
export interface TaskCheck {
  id: Uuid
  /**
   * The note. Absent from the answers of servers older than issue #119:
   * those derived the checks from the revisions they still kept, so an entry
   * they no longer send is not one to forget.
   */
  note_id?: Uuid
  /** When the user checked them, on their device. */
  at: IsoDateTime
  /** Number of tasks checked, at least 1. */
  count: number
}

/**
 * Answer of `GET /api/stats/task-checks?since=<IsoDateTime>`: the checks the
 * server received at or after `since` (or over the whole history window), in
 * the order it received them. `at` may be days earlier: the device was
 * offline.
 */
export interface TaskChecksResponse {
  checks: TaskCheck[]
  /**
   * Value of `since` for the next call, sent back unchanged. On the last page
   * it is a few minutes before the last entry received: entries already
   * received come again, to be stored by `id`.
   */
  next_since: IsoDateTime
  /** Whether more entries are waiting after `next_since`. */
  has_more: boolean
}
