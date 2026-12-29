import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { i18n } from '@/i18n'
import { noteAfterRemoval } from '@/helpers/next_note'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'
import { useNoticesStore } from './notices'

/** How long the "moved to trash" notice, and its Undo, stay (ms). */
export const trashNoticeMs = 10_000

/**
 * Moving notes to the trash from the interface: the next note of the list
 * takes the place of the open one, and a notice offers to undo.
 */
export const useTrashStore = defineStore('trash', () => {
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notes = useNotesStore()
  const notices = useNoticesStore()

  /** A window that shows one note only (desktop app): the note stays there once trashed. */
  const keepsNoteOpen = ref(false)

  /** The open draft is saved first: the note is trashed with its last title and text. */
  async function trash(noteIds: Iterable<string>): Promise<void> {
    const ids = [...noteIds]
    if (ids.length === 0) return
    await library.flushPending()
    const openId = navigation.openNoteId
    const list = navigation.visibleNotes.map((note) => note.id)
    const next = noteAfterRemoval(list, new Set(ids), openId)
    await notes.trash(ids)
    // Unless the user opened another note meanwhile.
    if (!keepsNoteOpen.value && navigation.openNoteId === openId) navigation.openNoteId = next
    const reopenId = openId !== null && ids.includes(openId) ? openId : null
    notices.show({
      key: 'trash',
      text: i18n.global.t('notes.trashNotice.moved', ids.length),
      action: { label: i18n.global.t('notes.trashNotice.undo'), run: () => undo(ids, reopenId) },
      duration: trashNoticeMs,
    })
  }

  /** Undoing a move opens `reopenId` again: the note that was open, when it was among them. */
  async function undo(ids: readonly string[], reopenId: string | null): Promise<void> {
    const fallback = navigation.restoreNotebook
    if (!fallback) return
    await notes.restore(ids, fallback)
    if (reopenId) navigation.openNoteId = reopenId
  }

  // Signed out, or another account: these notes are out of reach.
  watch(
    () => library.userId,
    () => notices.dismiss('trash')
  )

  return { keepsNoteOpen, trash }
})
