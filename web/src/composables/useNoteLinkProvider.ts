import { useI18n } from 'vue-i18n'
import type { NoteLinkProvider } from '@/editor/note_link_completion'
import { newId } from '@/helpers/clock'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'

/**
 * What the « [[ » completion needs from the app: the notes (summaries),
 * their bodies read on demand from Dexie, and a way to
 * create a missing note (in the open note's notebook, in one write) and
 * open it (SPEC §8.2).
 */
export function useNoteLinkProvider(): NoteLinkProvider {
  const { t } = useI18n()
  const notes = useNotesStore()
  const library = useLibraryStore()
  const navigation = useNavigationStore()

  function create(title: string): string | null {
    const notebookId = navigation.openNote?.notebook_id ?? navigation.newNoteNotebook
    if (!notebookId) return null
    const id = newId()
    const origin = navigation.openNoteId
    void notes
      .create(notebookId, { id, title })
      .then(() => {
        // Opened only if the user is still on the note holding the link.
        if (navigation.openNoteId === origin) navigation.open(id)
      })
      // A failed local write leaves a link to a missing note, which opens nothing.
      .catch(() => undefined)
    return id
  }

  return {
    notes: () => notes.all,
    body: async (id) => (await library.readNotes([id]))[0]?.body ?? '',
    create,
    untitled: () => t('notes.list.untitled'),
  }
}
