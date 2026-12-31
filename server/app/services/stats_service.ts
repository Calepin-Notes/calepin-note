import { DateTime } from 'luxon'
import { maxTaskChecksPerPage } from '@calepin/shared'
import type { TaskChecksResponse } from '@calepin/shared'
import type User from '#models/user'
import NoteTaskCheck from '#models/note_task_check'
import OwnedRepository from '#services/owned_repository'
import { taskChecksLowerBound, taskChecksPage } from '#helpers/task_checks'
import type { TaskCheckScan, TaskCheckScanOptions } from '#types/stats'

/**
 * Activity statistics computed by the server (SPEC §8.4).
 */
export default class StatsService {
  /**
   * Tasks the user checked, recorded with each accepted change of a note
   * (`EntityWriteService`), in the order the server received them.
   *
   * - `since` is a date of **reception**, inclusive and kept within the
   *   history window (`activityHistoryDays`); null means the whole window,
   *   and one in the future is brought back to a few minutes before now. The
   *   date of an entry is the device's and may be days earlier: following it
   *   would miss what a device sends after a while offline.
   * - At most `pageSize` entries are read per call, in `(created_at, id)`
   *   order. `next_since` is the instant of the last one while `has_more` is
   *   true, `clockMargin` before it on the last page (the lower bound when
   *   there was none): the client sends it back unchanged to go on, and
   *   again later to catch up.
   * - The entries stamped from `next_since` on are answered again, so that
   *   one stamped too early by a clock that stepped back is still found: the
   *   client must store checks by `id`. Nothing is skipped at a page
   *   boundary that falls between two entries of the same instant.
   * - Entries of deleted notes still count until the note is purged, which
   *   removes them.
   */
  async taskChecks(
    user: User,
    since: DateTime | null,
    options: TaskCheckScanOptions = {}
  ): Promise<TaskChecksResponse> {
    const scan: TaskCheckScan = {
      lowerBound: taskChecksLowerBound(since, options.now ?? DateTime.now()),
      pageSize: options.pageSize ?? maxTaskChecksPerPage,
    }
    const checks = await new OwnedRepository(NoteTaskCheck, user.id)
      .query()
      .where('note_task_checks.created_at', '>=', scan.lowerBound.toJSDate())
      .orderBy('note_task_checks.created_at', 'asc')
      .orderBy('note_task_checks.id', 'asc')
      .limit(scan.pageSize + 1)
    return taskChecksPage(checks, scan)
  }
}
