import type { Note, NoteTag, Notebook, Tag } from '@calepin/shared'
import { touch } from './entities'
import { descendantIds } from './notebook_tree'

/**
 * Pure planning of multi-entity changes. Each function returns the records to
 * write; the stores save them (with their outbox entries) in one transaction.
 */

export function trashNotes(notes: readonly Note[], now: string): Note[] {
  return notes.filter((note) => note.trashed_at === null).map((note) => touch(note, { trashed_at: now }, now))
}

/**
 * Restored notes go back to their notebook, or to the default one when their
 * notebook was deleted meanwhile. Notes no longer in the trash are skipped.
 */
export function restoreNotes(
  notes: readonly Note[],
  liveNotebookIds: ReadonlySet<string>,
  defaultNotebookId: string,
  now: string
): Note[] {
  return notes
    .filter((note) => note.trashed_at !== null)
    .map((note) =>
      touch(
        note,
        {
          trashed_at: null,
          notebook_id: liveNotebookIds.has(note.notebook_id) ? note.notebook_id : defaultNotebookId,
        },
        now
      )
    )
}

function deleteRecords<T extends Note | NoteTag | Notebook | Tag>(records: readonly T[], now: string): T[] {
  return records.map((record) => touch(record, { deleted_at: now } as Partial<T>, now))
}

export interface NotesRemoval {
  notes: Note[]
  noteTags: NoteTag[]
}

/**
 * Permanent deletion (soft delete with `deleted_at`, purged by the server).
 * Only notes still in the trash are deleted: one restored meanwhile (in
 * another tab, for instance) is kept.
 */
export function deleteNotesForever(
  notes: readonly Note[],
  noteTags: readonly NoteTag[],
  now: string
): NotesRemoval {
  const trashed = notes.filter((note) => note.trashed_at !== null)
  const ids = new Set(trashed.map((note) => note.id))
  return {
    notes: deleteRecords(trashed, now),
    noteTags: deleteRecords(
      noteTags.filter((link) => ids.has(link.note_id)),
      now
    ),
  }
}

export interface NotebookRemoval {
  notebooks: Notebook[]
  notes: Note[]
}

/**
 * Deleting a notebook deletes its subnotebooks and sends their notes to the
 * trash (they can still be restored). The default notebook is kept.
 */
export function removeNotebook(
  notebooks: readonly Notebook[],
  notes: readonly Note[],
  id: string,
  now: string
): NotebookRemoval {
  const ids = descendantIds(notebooks, id)
  const removed = notebooks.filter((notebook) => ids.has(notebook.id))
  if (removed.some((notebook) => notebook.is_default)) {
    return { notebooks: [], notes: [] }
  }
  return {
    notebooks: deleteRecords(removed, now),
    notes: trashNotes(
      notes.filter((note) => ids.has(note.notebook_id)),
      now
    ),
  }
}

export interface TagRemoval {
  tag: Tag
  noteTags: NoteTag[]
}

export function removeTag(tag: Tag, noteTags: readonly NoteTag[], now: string): TagRemoval {
  const [deleted] = deleteRecords([tag], now)
  return {
    tag: deleted as Tag,
    noteTags: deleteRecords(
      noteTags.filter((link) => link.tag_id === tag.id),
      now
    ),
  }
}

/**
 * Makes `id` the only default notebook. Nothing changes when `id` is not
 * among the live notebooks (deleted meanwhile): the account keeps a default.
 */
export function setDefaultNotebook(notebooks: readonly Notebook[], id: string, now: string): Notebook[] {
  if (!notebooks.some((notebook) => notebook.id === id)) return []
  return notebooks
    .filter((notebook) => notebook.is_default !== (notebook.id === id))
    .map((notebook) => touch(notebook, { is_default: notebook.id === id }, now))
}
