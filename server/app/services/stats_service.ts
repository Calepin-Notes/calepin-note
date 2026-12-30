import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { appRevisionAuthor, maxTaskChecksPerPage } from '@calepin/shared'
import type { TaskChecksResponse } from '@calepin/shared'
import type User from '#models/user'
import NoteRevision from '#models/note_revision'
import OwnedRepository from '#services/owned_repository'
import { taskChecksLowerBound, taskChecksPage } from '#helpers/task_checks'
import type { ScannedRevision, TaskCheckScan, TaskCheckScanOptions } from '#types/stats'

/**
 * Whether a body may hold a checked task (`[x]` or `[X]`). Wider than the
 * shared `markdownTasks`, which decides: it only spares reading the bodies
 * that cannot count anything.
 */
const mayHoldCheckedTask = String.raw`note_revisions.body ~* '\[x\]'`

/**
 * Whether the bodies of a revision are worth reading: it was written by the
 * user in the apps (one binding: the author kind) and may hold a checked
 * task. A revision written by an MCP agent never yields an event.
 */
const mayCountChecks = `note_revisions.author_kind = ? AND ${mayHoldCheckedTask}`

/**
 * Body of the revision written just before the outer one, for the same
 * note. By revision number, not by date: when a clock stepped back, dates
 * would pair the wrong revisions and count a task twice. Whoever wrote it
 * matters not: a task checked by an agent is then already checked in the
 * predecessor of the user's next revision, and is not counted for the user.
 * Correlated on the owner of the outer row, which the owner scope restricts:
 * the predecessor always belongs to the same user. No user input enters this
 * SQL.
 */
const previousBody = `
  SELECT previous.body
  FROM note_revisions AS previous
  WHERE previous.note_id = note_revisions.note_id
    AND previous.user_id = note_revisions.user_id
    AND previous.revision < note_revisions.revision
  ORDER BY previous.revision DESC
  LIMIT 1`

/**
 * Activity statistics computed by the server (SPEC §8.4).
 */
export default class StatsService {
  /**
   * Tasks the user checked, derived from the history of their notes: each
   * revision is compared with the previous revision of the same note and
   * listed when it checked at least one task, oldest first.
   *
   * - `since` is **inclusive** and kept within the history window
   *   (`activityHistoryDays`); null means the whole window, and one in the
   *   future is brought back to a few minutes before now.
   * - At most `pageSize` revisions are scanned per call, in
   *   `(created_at, id)` order. `next_since` is the instant of the last one
   *   scanned while `has_more` is true, `clockMargin` before it on the last
   *   page (the lower bound when none was scanned): the client sends it back
   *   unchanged to go on, and again later to catch up.
   * - The revisions stamped from `next_since` on are answered again, so
   *   that one stamped too early by a clock that stepped back is still
   *   found: the client must store checks by `id`. Nothing is skipped at a
   *   page boundary that falls between two revisions of the same instant.
   * - Only revisions written by the user in the apps (`author_kind` of
   *   `appRevisionAuthor`) yield an event: what an MCP agent checks is never
   *   counted, neither then nor in the user's next revision, which is
   *   compared with the agent's body. Agent revisions are still scanned:
   *   they count in `pageSize` and move the cursor. A restored revision is
   *   written with the app author and counts like any edit of the user.
   * - Revisions of deleted notes still count until the note is purged; the
   *   oldest kept revision of a note is a baseline and counts nothing.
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
    return taskChecksPage(await this.scanRevisions(user.id, scan), scan)
  }

  /**
   * One page of the owner's revisions plus one, each with the body of its
   * predecessor. Bodies that cannot count anything (no checked task, or
   * written by an agent) are not read at all.
   */
  private async scanRevisions(ownerId: string, scan: TaskCheckScan): Promise<ScannedRevision[]> {
    const revisions = await new OwnedRepository(NoteRevision, ownerId)
      .query()
      .clearSelect()
      .select('note_revisions.id', 'note_revisions.created_at')
      .select(
        db.raw(`CASE WHEN ${mayCountChecks} THEN note_revisions.body END AS checked_body`, [
          appRevisionAuthor.kind,
        ]),
        db.raw(`CASE WHEN ${mayCountChecks} THEN (${previousBody}) END AS previous_body`, [
          appRevisionAuthor.kind,
        ])
      )
      .where('note_revisions.created_at', '>=', scan.lowerBound.toJSDate())
      .orderBy('note_revisions.created_at', 'asc')
      .orderBy('note_revisions.id', 'asc')
      .limit(scan.pageSize + 1)
    return revisions.map((revision) => ({
      id: revision.id,
      createdAt: revision.createdAt,
      body: revision.$extras.checked_body,
      previousBody: revision.$extras.previous_body,
    }))
  }
}
