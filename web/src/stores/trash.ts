import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { noteAfterRemoval } from '@/helpers/next_note'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'

/** How long the "moved to trash" notice, and its Undo, stay (ms). */
export const trashNoticeMs = 10_000

interface TrashNotice {
  ids: readonly string[]
  /** The note that was open, among them: undoing opens it again. */
  reopenId: string | null
}

/**
 * Moving notes to the trash from the interface: the next note of the list
 * takes the place of the open one, and a notice offers to undo.
 */
export const useTrashStore = defineStore('trash', () => {
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notes = useNotesStore()

  const notice = ref<TrashNotice | null>(null)
  /** A window that shows one note only (desktop app): the note stays there once trashed. */
  const keepsNoteOpen = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  function dismiss(): void {
    clearTimeout(timer)
    notice.value = null
  }

  /** Keeps the notice while the user is on it (pointer or focus). */
  function holdNotice(): void {
    clearTimeout(timer)
  }

  /** Lets the notice go after its delay. */
  function releaseNotice(): void {
    clearTimeout(timer)
    timer = setTimeout(dismiss, trashNoticeMs)
  }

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
    notice.value = { ids, reopenId: openId !== null && ids.includes(openId) ? openId : null }
    releaseNotice()
  }

  async function undo(): Promise<void> {
    const undone = notice.value
    const fallback = navigation.restoreNotebook
    if (!undone || !fallback) return
    dismiss()
    await notes.restore(undone.ids, fallback)
    if (undone.reopenId) navigation.openNoteId = undone.reopenId
  }

  // Signed out, or another account: these notes are out of reach.
  watch(() => library.userId, dismiss)

  return { notice, keepsNoteOpen, trash, undo, holdNotice, releaseNotice }
})
