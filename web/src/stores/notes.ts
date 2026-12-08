import { computed } from 'vue'
import { defineStore } from 'pinia'
import type { Note, NoteStatus } from '@calepin/shared'
import type { WriteTransaction } from '@/db/writes'
import { isStaleDraft, type DraftChanges, type DraftGuard } from '@/helpers/draft_sync'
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

  /**
   * New note. `id` lets a caller know it before the write (a « [[ » link is
   * inserted at once), `title` saves the title in the same write.
   */
  async function create(notebookId: string, fields: { id?: string; title?: string } = {}): Promise<Note> {
    const context = library.newContext()
    const record = buildNote({ ...context, id: fields.id ?? context.id }, { notebookId, title: fields.title })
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

  /**
   * Saves the editor's draft unless the server replaced the note since the
   * draft loaded it (`isStaleDraft`): then nothing is written and the
   * draft rebases its edits. A note that is gone counts as saved.
   */
  async function saveDraft(id: string, changes: DraftChanges, guard: DraftGuard): Promise<boolean> {
    return library.transact(async (tx) => {
      const stored = await tx.get('notes', id)
      if (!stored) return true
      if (isStaleDraft(stored, guard)) return false
      await putNotes(tx, [touch<Note>(stored, changes, nowIso())])
      return true
    })
  }

  async function setStatus(ids: Iterable<string>, status: NoteStatus): Promise<void> {
    await updateMany(ids, { status })
  }

  async function moveTo(ids: Iterable<string>, notebookId: string): Promise<void> {
    await updateMany(ids, { notebook_id: notebookId })
  }

  /**
   * Copy of a note with its tags (Ctrl/Cmd+D). `copyTitle` builds the
   * localized title of the copy from the stored title, read in the same
   * transaction (the live mirror may not show the last saved title yet).
   * Notes in the trash are not duplicated.
   */
  async function duplicate(id: string, copyTitle: (title: string) => string): Promise<Note | null> {
    const context = library.newContext()
    return library.transact(async (tx) => {
      const source = await tx.get('notes', id)
      if (!source || source.trashed_at) return null
      const title = copyTitle(source.title)
      const copy = {
        ...buildNote(context, {
          notebookId: source.notebook_id,
          title,
          body: source.body,
          status: source.status,
        }),
        pinned: source.pinned,
      }
      const links = (await tx.linksBy('note_id', [id])).map((link) =>
        buildNoteTag(library.newContext(), copy.id, link.tag_id)
      )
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
   * Restores notes; those whose notebook is gone go to `fallbackNotebookId`,
   * or to the stored default notebook when that one is gone too.
   */
  async function restore(ids: Iterable<string>, fallbackNotebookId: string): Promise<void> {
    await library.transact(async (tx) => {
      const notebooks = await tx.all('notebooks')
      const liveNotebooks = new Set(notebooks.map((notebook) => notebook.id))
      const fallback = liveNotebooks.has(fallbackNotebookId)
        ? fallbackNotebookId
        : notebooks.find((notebook) => notebook.is_default)?.id
      if (!fallback) return
      await putNotes(tx, restoreNotes(await tx.getMany('notes', ids), liveNotebooks, fallback, nowIso()))
    })
  }

  async function deleteForever(ids: Iterable<string>): Promise<void> {
    await library.transact(async (tx) => {
      const notes = await tx.getMany('notes', ids)
      const links = await tx.linksBy(
        'note_id',
        notes.map((note) => note.id)
      )
      const removal = deleteNotesForever(notes, links, nowIso())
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
    saveDraft,
    setStatus,
    moveTo,
    duplicate,
    trash,
    restore,
    deleteForever,
  }
})
