import { useI18n } from 'vue-i18n'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'

/**
 * Note actions that depend on the current view or on translated text.
 */
export function useNoteActions() {
  const { t } = useI18n()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notes = useNotesStore()
  const tags = useTagsStore()

  /**
   * New note in the viewed notebook (otherwise the default notebook, or the
   * workspace's root when the default is outside the workspace), carrying
   * the viewed tag or status, then opened.
   */
  async function createNote(): Promise<void> {
    const view = navigation.view
    const notebookId = navigation.newNoteNotebook
    if (!notebookId) return
    const note = await notes.create(notebookId)
    if (view.kind === 'status') await notes.setStatus([note.id], view.status)
    if (view.kind === 'tag') {
      const tag = tags.byId.get(view.id)
      if (tag) await tags.addToNotes([note.id], tag.name)
    }
    navigation.openNoteId = note.id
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
    if (copy) navigation.openNoteId = copy.id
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

  return { createNote, duplicateNote, restoreNotes, emptyTrash }
}
