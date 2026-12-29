import { useRouter } from 'vue-router'
import { desktopWindows, type DesktopWindows } from '@/helpers/desktop_window'
import { NOTE_WINDOW_ROUTE } from '@/helpers/note_window'
import { PRESENTATION_ROUTE } from '@/helpers/presentation'
import { useLibraryStore } from '@/stores/library'

/**
 * What the desktop app does with an open note (SPEC §8.10): show it as
 * slides, or in a window of its own. Both save the draft first, so that the
 * other screen starts from the last edits.
 */
export function useDesktopNoteActions(windows: DesktopWindows | null = desktopWindows()) {
  const router = useRouter()
  const library = useLibraryStore()

  /** Whether the note's menu offers them: in the main window of the desktop app only. */
  function areOffered(): boolean {
    return windows !== null && router.currentRoute.value.name !== NOTE_WINDOW_ROUTE
  }

  async function presentNote(id: string): Promise<void> {
    await library.flushPending()
    await router.push({ name: PRESENTATION_ROUTE, params: { id } })
  }

  async function openInWindow(id: string): Promise<void> {
    await library.flushPending()
    await windows?.openNote(id)
  }

  return { areOffered, presentNote, openInWindow }
}
