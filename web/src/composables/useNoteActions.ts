import { useI18n } from 'vue-i18n'
import type { Note, NoteStatus } from '@calepin/shared'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useNoticesStore } from '@/stores/notices'
import { useTagsStore } from '@/stores/tags'

/**
 * Note actions that depend on the current view or on translated text.
 */
export function useNoteActions() {
  const { t } = useI18n()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  const notices = useNoticesStore()
  const tags = useTagsStore()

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

  /**
   * The "New note" button, its shortcut and the tray (SPEC §8.6): a blank
   * note from the current view (see `createNoteInView`), opened at once.
   * Templates are behind the button's arrow and Ctrl/Cmd+T.
   */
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

  /**
   * Says what was just done to notes when the screen may not show it (issue
   * #33): they left the list, or are not all in sight. The last one counts.
   */
  function say(text: string): void {
    notices.show({ key: 'notes', text })
  }

  async function restoreNotes(ids: readonly string[]): Promise<void> {
    const fallback = navigation.restoreNotebook
    if (!fallback || ids.length === 0) return
    const count = ids.length
    await notes.restore(ids, fallback)
    say(t('notes.done.restored', count))
  }

  async function moveNotes(ids: readonly string[], notebookId: string): Promise<void> {
    const notebook = notebooks.byId.get(notebookId)
    if (!notebook || ids.length === 0) return
    const count = ids.length
    await notes.moveTo(ids, notebookId)
    say(t('notes.done.moved', { notebook: notebook.name }, count))
  }

  async function setNotesStatus(ids: readonly string[], status: NoteStatus): Promise<void> {
    if (ids.length === 0) return
    const count = ids.length
    await notes.setStatus(ids, status)
    say(t('notes.done.status', { status: t(`notes.status.${status}`) }, count))
  }

  async function tagNotes(ids: readonly string[], name: string): Promise<void> {
    if (ids.length === 0) return
    const count = ids.length
    const tag = await tags.addToNotes(ids, name)
    if (tag) say(t('notes.done.tagged', { tag: tag.name }, count))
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
    duplicateNote,
    restoreNotes,
    moveNotes,
    setNotesStatus,
    tagNotes,
    emptyTrash,
  }
}
