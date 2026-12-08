import { useI18n } from 'vue-i18n'
import type { NoteLinkProvider } from '@/editor/note_link_completion'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'

/**
 * What the « [[ » completion needs from the app: the notes, and a way to
 * create a missing note (in the open note's notebook) and open it.
 */
export function useNoteLinkProvider(): NoteLinkProvider {
  const { t } = useI18n()
  const notes = useNotesStore()
  const navigation = useNavigationStore()

  async function create(title: string): Promise<string> {
    const notebookId = navigation.openNote?.notebook_id ?? navigation.newNoteNotebook
    if (!notebookId) throw new Error('No notebook for the new note')
    const note = await notes.create(notebookId)
    await notes.update(note.id, { title })
    return note.id
  }

  return {
    notes: () => notes.all,
    create,
    // Set directly: the new note may not be in the live data yet.
    open: (id) => (navigation.openNoteId = id),
    untitled: t('notes.list.untitled'),
  }
}
