/**
 * Server-side types of the activity statistics (SPEC §8.4). The wire
 * contract (`TaskChecksResponse`) lives in `@calepin/shared`.
 */
import type { DateTime } from 'luxon'

/** One revision read by the task check scan, next to its predecessor. */
export interface ScannedRevision {
  id: string
  createdAt: DateTime
  /**
   * Body of the revision; null when it cannot count anything: no checked
   * task at all, or a revision written by an MCP agent.
   */
  body: string | null
  /** Body of the previous revision of the same note; null when there is none. */
  previousBody: string | null
}

/** Bounds of one task check scan. */
export interface TaskCheckScan {
  /** Revisions written at or after this instant are scanned. */
  lowerBound: DateTime
  /** Most revisions scanned by the call. */
  pageSize: number
}

/** Overridable settings of a task check scan; production uses the defaults. */
export interface TaskCheckScanOptions {
  /** Defaults to the current time. */
  now?: DateTime
  /** Defaults to the shared `maxTaskChecksPerPage`. */
  pageSize?: number
}
