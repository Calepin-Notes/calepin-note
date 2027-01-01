/**
 * Server-side types of the activity statistics (SPEC §8.4). The wire
 * contract (`TaskChecksResponse`) lives in `@calepin/shared`.
 */
import type { DateTime } from 'luxon'
import type { LoggedTaskChecks } from '@calepin/shared'

/** One entry read by the statistics. */
export interface ScannedTaskCheck {
  id: string
  noteId: string
  /** When the user checked the tasks, on the device. */
  checkedAt: DateTime
  /** When the server received them: the order of the pages. */
  createdAt: DateTime
  count: number
}

/** Tasks checked to store with an accepted change of a note. */
export interface DatedTaskChecks {
  checkedAt: DateTime
  count: number
}

/** What is known of the tasks a change of a note checked. */
export interface TaskCheckSource {
  /** Sent by the device; undefined when it sent none it could be believed on. */
  logged: readonly LoggedTaskChecks[] | undefined
  /** Body before the change; null for a new note. */
  before: string | null
  after: string
}

/** Bounds of one task check scan. */
export interface TaskCheckScan {
  /** Entries received at or after this instant are read. */
  lowerBound: DateTime
  /** Most entries read by the call. */
  pageSize: number
}

/** Overridable settings of a task check scan; production uses the defaults. */
export interface TaskCheckScanOptions {
  /** Defaults to the current time. */
  now?: DateTime
  /** Defaults to the shared `maxTaskChecksPerPage`. */
  pageSize?: number
}
