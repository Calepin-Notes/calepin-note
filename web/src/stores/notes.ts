import { computed } from 'vue'
import { defineStore } from 'pinia'
import type { Note, NoteStatus } from '@calepin/shared'
import type { WriteTransaction } from '@/db/writes'
import { isStaleDraft, type DraftChanges, type DraftFields, type DraftGuard } from '@/helpers/draft_sync'
import { buildNote, buildNoteTag, touch } from '@/helpers/entities'
import { newId, nowIso } from '@/helpers/clock'
import { fitCopyTitle, limitNoteText } from '@/helpers/field_limits'
import { deleteNotesForever, restoreNotes, trashNotes } from '@/helpers/library_changes'
import { buildConflictCopy } from '@/helpers/sync_conflicts'
import { useLibraryStore } from './library'
import { conflictCopyTitle } from './sync'

export type NoteChanges = Partial<Pick<Note, 'title' | 'body' | 'status' | 'pinned' | 'notebook_id'>>

/**
 * `id` lets a caller know it before the write (a « [[ » link is inserted at
 * once); `title` and `status` are saved in the same write.
 */
export interface NewNoteFields {
  id?: string
  title?: string
  status?: NoteStatus
}

export interface NewNote {
  note: Note
  /** Resolves once the note is written, rejects when it cannot be. */
  stored: Promise<void>
}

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
   * New note, known at once, and its write (`stored`): a caller can show the
   * note without waiting for the device's storage (issue #409).
   */
  function begin(notebookId: string, fields: NewNoteFields = {}): NewNote {
    const { id, ...input } = fields
    const context = library.newContext()
    const note = buildNote({ ...context, id: id ?? context.id }, { notebookId, ...input })
    return { note, stored: library.transact((tx) => putNotes(tx, [note])) }
  }

  /** New note, once it is written. */
  async function create(notebookId: string, fields: NewNoteFields = {}): Promise<Note> {
    const { note, stored } = begin(notebookId, fields)
    await stored
    return note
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
        notes.map((note) => touch<Note>(note, limitNoteText(changes), now))
      )
    })
  }

  async function update(id: string, changes: NoteChanges): Promise<void> {
    await updateMany([id], changes)
  }

  /**
   * Clears the « written by an agent » mark of an opened note (SPEC §8.7),
   * synced to the other devices. Not an edit: `updated_at` is kept, so the
   * note does not move in a list sorted by date.
   */
  async function markRead(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const note = await tx.get('notes', id)
      if (!note?.agent_unread) return
      await putNotes(tx, [{ ...note, agent_unread: false }])
    })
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
      await putNotes(tx, [touch<Note>(stored, limitNoteText(changes), nowIso())])
      return true
    })
  }

  /**
   * Keeps a draft that clashed with a new server version as a conflict
   * copy (same path as a sync conflict, `buildConflictCopy`): « Titre
   * (conflit du JJ/MM/AAAA) » in the same notebook, with the same tags,
   * listed in the conflicts. The open note keeps the server version.
   */
  async function keepDraftCopy(id: string, draft: DraftFields): Promise<void> {
    const { userId, now } = library.newContext()
    await library.transact(async (tx) => {
      const stored = await tx.get('notes', id)
      if (!stored) return
      const local: Note = { ...stored, ...limitNoteText(draft), user_id: userId }
      const copy = buildConflictCopy({
        entity: 'notes',
        local,
        server: stored,
        base: null,
        localLinks: await tx.linksBy('note_id', [id]),
        now,
        newId,
        copyTitle: (title) => conflictCopyTitle(title, now),
      })
      await tx.put([
        { entity: 'notes', record: copy.note },
        ...copy.links.map((record) => ({ entity: 'note_tags' as const, record })),
      ])
      await tx.addConflict(copy.conflict)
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
      const title = fitCopyTitle(source.title, copyTitle)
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
    begin,
    create,
    update,
    markRead,
    updateMany,
    saveDraft,
    keepDraftCopy,
    setStatus,
    moveTo,
    duplicate,
    trash,
    restore,
    deleteForever,
  }
})
