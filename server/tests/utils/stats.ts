import type { DateTime } from 'luxon'
import { appRevisionAuthor, type RevisionAuthor } from '@calepin/shared'
import type NoteRevision from '#models/note_revision'
import type NoteTaskCheck from '#models/note_task_check'
import type User from '#models/user'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { NoteTaskCheckFactory } from '#database/factories/note_task_check_factory'

/** One history entry to write: the body of the note at an instant. */
export interface RevisionStep {
  at: DateTime
  body: string
  /** Who wrote it; the user in the apps by default. */
  author?: RevisionAuthor
}

/**
 * Writes the history of a new note of `owner`, one revision per step, in the
 * order given.
 */
export async function writeHistory(
  owner: User,
  steps: readonly RevisionStep[]
): Promise<NoteRevision[]> {
  const note = await NoteFactory.merge({ userId: owner.id }).create()
  return NoteRevisionFactory.merge(
    steps.map((step, index) => ({
      userId: owner.id,
      noteId: note.id,
      revision: index + 1,
      body: step.body,
      createdAt: step.at,
      author: (step.author ?? appRevisionAuthor).name,
      authorKind: (step.author ?? appRevisionAuthor).kind,
    }))
  ).createMany(steps.length)
}

/** Tasks checked in one note of `owner`, one entry per instant of reception. */
export async function receiveTaskChecks(
  owner: User,
  received: readonly DateTime[]
): Promise<NoteTaskCheck[]> {
  const note = await NoteFactory.merge({ userId: owner.id }).create()
  return NoteTaskCheckFactory.merge(
    received.map((createdAt) => ({ userId: owner.id, noteId: note.id, createdAt }))
  ).createMany(received.length)
}
