import { computed } from 'vue'
import { defineStore } from 'pinia'
import type { Note, NoteStatus } from '@calepin/shared'
import type { WriteTransaction } from '@/db/writes'
import { buildNote, buildNoteTag, touch } from '@/helpers/entities'
import { nowIso } from '@/helpers/clock'
import { deleteNotesForever, restoreNotes, trashNotes } from '@/helpers/library_changes'
import { useLibraryStore } from './library'

export type NoteChanges = Partial<Pick<Note, 'title' | 'body' | 'status' | 'pinned' | 'notebook_id'>>

function putNotes(tx: WriteTransaction, records: readonly Note[]): Promise<void> {
  return tx.put(records.map((record) => ({ entity: 'notes' as const, record })))
}

/**
 * Notes: creation, edits, statuses, pinning, bulk actions and trash.
 */
export const useNotesStore = defineStore('notes', () => {
  const library = useLibraryStore()

  const all = computed(() => library.notes)
  const byId = computed(() => new Map(all.value.map((note) => [note.id, note])))
  const trashed = computed(() => all.value.filter((note) => note.trashed_at !== null))

  async function create(notebookId: string): Promise<Note> {
    const record = buildNote(library.newContext(), { notebookId })
    await library.transact((tx) => putNotes(tx, [record]))
    return record
  }

  /**
   * Updates notes in one transaction. A move to a notebook that is gone
   * (deleted meanwhile, e.g. in another tab) is ignored.
   */
  async function updateMany(ids: Iterable<string>, changes: NoteChanges): Promise<void> {
    await library.transact(async (tx) => {
      if (changes.notebook_id !== undefined && !(await tx.get('notebooks', changes.notebook_id))) return
      const now = nowIso()
      const notes = await tx.getMany('notes', ids)
      await putNotes(
        tx,
        notes.map((note) => touch<Note>(note, changes, now))
      )
    })
  }

  async function update(id: string, changes: NoteChanges): Promise<void> {
    await updateMany([id], changes)
  }

  async function setStatus(ids: Iterable<string>, status: NoteStatus): Promise<void> {
    await updateMany(ids, { status })
  }

  async function moveTo(ids: Iterable<string>, notebookId: string): Promise<void> {
    await updateMany(ids, { notebook_id: notebookId })
  }

  /**
   * Copy of a note with its tags (Ctrl/Cmd+D). `title` is the localized
   * title of the copy.
   */
  async function duplicate(id: string, title: string): Promise<Note | null> {
    const context = library.newContext()
    return library.transact(async (tx) => {
      const source = await tx.get('notes', id)
      if (!source) return null
      const copy = {
        ...buildNote(context, {
          notebookId: source.notebook_id,
          title,
          body: source.body,
          status: source.status,
        }),
        pinned: source.pinned,
      }
      const links = (await tx.all('note_tags'))
        .filter((link) => link.note_id === id)
        .map((link) => buildNoteTag(library.newContext(), copy.id, link.tag_id))
      await tx.put([
        { entity: 'notes', record: copy },
        ...links.map((record) => ({ entity: 'note_tags' as const, record })),
      ])
      return copy
    })
  }

  async function trash(ids: Iterable<string>): Promise<void> {
    await library.transact(async (tx) => putNotes(tx, trashNotes(await tx.getMany('notes', ids), nowIso())))
  }

  /**
   * Restores notes; those whose notebook is gone go to `fallbackNotebookId`.
   */
  async function restore(ids: Iterable<string>, fallbackNotebookId: string): Promise<void> {
    await library.transact(async (tx) => {
      const liveNotebooks = new Set((await tx.all('notebooks')).map((notebook) => notebook.id))
      await putNotes(
        tx,
        restoreNotes(await tx.getMany('notes', ids), liveNotebooks, fallbackNotebookId, nowIso())
      )
    })
  }

  async function deleteForever(ids: Iterable<string>): Promise<void> {
    await library.transact(async (tx) => {
      const removal = deleteNotesForever(await tx.getMany('notes', ids), await tx.all('note_tags'), nowIso())
      await tx.put([
        ...removal.notes.map((record) => ({ entity: 'notes' as const, record })),
        ...removal.noteTags.map((record) => ({ entity: 'note_tags' as const, record })),
      ])
    })
  }

  return {
    all,
    byId,
    trashed,
    create,
    update,
    updateMany,
    setStatus,
    moveTo,
    duplicate,
    trash,
    restore,
    deleteForever,
  }
})
