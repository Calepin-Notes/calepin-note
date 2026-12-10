import type { DateTime } from 'luxon'
import type NoteRevision from '#models/note_revision'
import type User from '#models/user'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

/** One history entry to write: the body of the note at an instant. */
export interface RevisionStep {
  at: DateTime
  body: string
}

/**
 * Writes the history of a note of `owner`, one revision per step, in the
 * order given. Without `noteId`, a note is created first.
 */
export async function writeHistory(
  owner: User,
  steps: readonly RevisionStep[],
  noteId?: string
): Promise<NoteRevision[]> {
  const note = noteId ? null : await NoteFactory.merge({ userId: owner.id }).create()
  const id = noteId ?? note!.id
  return NoteRevisionFactory.merge(
    steps.map((step, index) => ({
      userId: owner.id,
      noteId: id,
      revision: index + 1,
      body: step.body,
      createdAt: step.at,
    }))
  ).createMany(steps.length)
}
