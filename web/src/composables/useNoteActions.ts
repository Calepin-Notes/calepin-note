import { useI18n } from 'vue-i18n'
import type { Note } from '@calepin/shared'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useTemplatesStore } from '@/stores/templates'

/**
 * Note actions that depend on the current view or on translated text.
 */
export function useNoteActions() {
  const { t } = useI18n()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notes = useNotesStore()
  const tags = useTagsStore()
  const templates = useTemplatesStore()

  /**
   * New note in the viewed notebook (otherwise the default notebook, or the
   * workspace's root when the default is outside the workspace), carrying
   * the viewed tag or status; `null` when the view allows no new note.
   */
  async function createNoteInView(): Promise<Note | null> {
    const view = navigation.view
    const notebookId = navigation.newNoteNotebook
    if (!notebookId) return null
    const note = await notes.create(notebookId)
    if (view.kind === 'status') await notes.setStatus([note.id], view.status)
    if (view.kind === 'tag') {
      const tag = tags.byId.get(view.id)
      if (tag) await tags.addToNotes([note.id], tag.name)
    }
    return note
  }

  /** New note from the current view (see `createNoteInView`), then opened. */
  async function createNote(): Promise<void> {
    const note = await createNoteInView()
    if (note) navigation.open(note.id)
  }

  /**
   * Desktop app (SPEC §8.10): new note from the current view, opened in its
   * own window by `openWindow`; this window keeps showing what it showed.
   */
  async function createNoteInWindow(openWindow: (noteId: string) => Promise<void>): Promise<void> {
    const note = await createNoteInView()
    if (note) await openWindow(note.id)
  }

  /**
   * The "New note" button (SPEC §8.6): with templates, the picker opens on
   * the blank note, its first choice; without any, a blank note at once.
   */
  async function newNote(): Promise<void> {
    if (templates.all.length === 0) return createNote()
    templates.openPicker(null, { offersBlank: true })
  }

  /**
   * Copies a note and opens the copy. The open draft is saved first, so the
   * copy carries the last edits (and the title typed just before).
   */
  async function duplicateNote(id: string): Promise<void> {
    await library.flushPending()
    const copy = await notes.duplicate(id, (title) =>
      t('notes.editor.copyTitle', { title: title.trim() || t('notes.list.untitled') })
    )
    if (copy) navigation.open(copy.id)
  }

  async function restoreNotes(ids: Iterable<string>): Promise<void> {
    const fallback = navigation.restoreNotebook
    if (fallback) await notes.restore(ids, fallback)
  }

  /**
   * Deletes forever the trashed notes the user sees (those of the workspace).
   */
  async function emptyTrash(): Promise<void> {
    await notes.deleteForever(navigation.trashNotes.map((note) => note.id))
  }

  return {
    createNote,
    createNoteInView,
    createNoteInWindow,
    newNote,
    duplicateNote,
    restoreNotes,
    emptyTrash,
  }
}
