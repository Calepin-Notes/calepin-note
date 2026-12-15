import { onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { desktopWindows, type DesktopWindows } from '@/helpers/desktop_window'
import { NOTE_WINDOW_ROUTE, noteIdParam, noteWindowTitle } from '@/helpers/note_window'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useLocalSession } from './useLocalSession'
import { useNoteActions } from './useNoteActions'

/**
 * A note in its own window (SPEC §8.10, desktop app): opens the local
 * session like the main window (each window syncs, taking turns with the
 * others through a Web Lock), then shows the note of the route, or creates
 * one in the default notebook when the route has none (a native entry point
 * such as the tray) and puts its id in the route, so a reload keeps it.
 *
 * The window follows the note's title. When the session ends (signed out
 * elsewhere, expired), it saves the draft and closes; on the web (a tab on
 * this route) it goes to the login page instead. `windows` replaces the
 * native windows in tests.
 */
export function useNoteWindow(windows: DesktopWindows | null = desktopWindows()) {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const session = useLocalSession()
  const { createNoteInView } = useNoteActions()

  async function showNote(): Promise<void> {
    if (!library.ready) return
    const id = noteIdParam(route.params.id)
    if (id) return navigation.open(id)
    await notebookForNewNote()
    const note = await createNoteInView()
    if (note) await router.replace({ name: NOTE_WINDOW_ROUTE, params: { id: note.id } })
  }

  /**
   * Resolves once the notebook of a new note is known: the default notebook
   * just created (or read) reaches the live data a moment after it is written.
   */
  function notebookForNewNote(): Promise<void> {
    return new Promise((resolve) => {
      const stop = watch(
        () => navigation.newNoteNotebook,
        (notebookId) => {
          if (notebookId === null) return
          queueMicrotask(() => stop())
          resolve()
        },
        { immediate: true }
      )
    })
  }

  async function start(): Promise<void> {
    await session.open()
    await showNote()
  }

  async function retry(): Promise<void> {
    await session.retry()
    await showNote()
  }

  /** Closes the window (back to the login page on the web). */
  async function exit(): Promise<void> {
    if (windows) await windows.close().catch(() => undefined)
    else await router.push({ name: 'login' })
  }

  /** Signed out or another account elsewhere: draft saved, local session closed. */
  async function leave(): Promise<void> {
    await library.flushPending()
    await session.close()
    await exit()
  }

  /** The session expired (sync got a 401) or another account signed in: same, session forgotten. */
  async function reconnect(): Promise<void> {
    await library.flushPending()
    await session.close()
    auth.forgetSession()
    await exit()
  }

  watch(
    () => noteIdParam(route.params.id),
    (id) => (id && library.ready ? navigation.open(id) : undefined)
  )
  watch(
    () => noteWindowTitle(navigation.currentNote?.title, t('notes.list.untitled')),
    (title) => {
      document.title = title
      windows?.setTitle(title).catch(() => undefined)
    }
  )
  // Pre-flush watcher, as in HomePage: the draft is saved before the editor unmounts.
  watch(() => auth.sessionChangedElsewhere, leave)
  onMounted(start)

  return {
    loadFailed: session.loadFailed,
    retrying: session.retrying,
    retry,
    reconnect,
  }
}
