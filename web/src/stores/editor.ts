import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { useStoredRef } from '@/composables/useStoredRef'
import {
  parseEditorPreferences,
  togglePreview,
  toggleSplit,
  type EditorMode,
  type EditorPreferences,
} from '@/helpers/editor_preferences'
import { canStep, currentEntry, emptyHistory, step, visit } from '@/helpers/note_history'
import type { NoteLinkTarget } from '@/helpers/note_links'
import { preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'

/** The editor on screen, as the command palette sees it: it runs the editor's commands by id. */
export interface EditorCommandTarget {
  /** Whether a command can run now (read when the palette opens). */
  canRun: (id: string) => boolean
  run: (id: string) => void
}

/**
 * State of the editor column (SPEC §8.1, §8.2): display mode and options
 * (remembered per user), distraction-free mode, back/forward history, and
 * the place to reveal once a linked note is open.
 */
export const useEditorStore = defineStore('editor', () => {
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const notes = useNotesStore()

  const preferences = useStoredRef(
    () => preferenceKey(library.userId, 'editor.preferences'),
    parseEditorPreferences
  )
  const focusMode = ref(false)
  const history = ref(emptyHistory)
  /** Where to scroll once the open note is shown (a line range or a heading). */
  const reveal = ref<{ noteId: string; target: NoteLinkTarget } | null>(null)
  /** Asks the header to open its actions menu (Ctrl/Cmd+J). */
  const actionsRequest = ref(0)
  /** Asks the header to open the note outline. */
  const outlineRequest = ref(0)
  /** Line (1-based) of the cursor or at the top of the view, for the outline (SPEC §8.5). */
  const activeLine = ref(1)
  /** The editor of an editable note, while it is on screen. */
  const commandTarget = shallowRef<EditorCommandTarget | null>(null)

  const mode = computed(() => preferences.value.mode)
  const exists = (id: string) => Boolean(notes.byId.get(id))

  function setMode(next: EditorMode): void {
    preferences.value = { ...preferences.value, mode: next }
  }

  function setPreference<K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]): void {
    preferences.value = { ...preferences.value, [key]: value }
  }

  watch(
    () => navigation.openNoteId,
    (id) => {
      activeLine.value = 1
      if (id) history.value = visit(history.value, id)
      // Distraction-free mode hides every way out but the editor's header.
      else focusMode.value = false
    }
  )

  function go(delta: -1 | 1): void {
    const next = step(history.value, delta, exists)
    if (next === history.value) return
    history.value = next
    const id = currentEntry(next)
    // A request like any other: on a phone, the stack goes to the editor.
    if (id) navigation.open(id)
  }

  /**
   * Scrolls a note to a line (1-based) in the editor and the preview. The
   * note is the one the line was read from (an outline, the palette), not
   * whatever is open by then: it is opened again if another one was. It
   * counts as a request to see the note: on a phone, the stack goes to the
   * editor (from the list or the sidebar, after the palette).
   */
  function revealLine(noteId: string, line: number): void {
    if (!exists(noteId)) return
    reveal.value = { noteId, target: { kind: 'lines', from: line, to: line } }
    navigation.open(noteId)
  }

  /** Opens a note from a link, then reveals its target. */
  function openLink(noteId: string, target: NoteLinkTarget): void {
    if (!exists(noteId)) return
    reveal.value = target.kind === 'note' ? null : { noteId, target }
    navigation.open(noteId)
  }

  function setCommandTarget(target: EditorCommandTarget): void {
    commandTarget.value = target
  }

  /** The editor leaves the screen; one that already took its place is kept. */
  function clearCommandTarget(target: EditorCommandTarget): void {
    if (commandTarget.value === target) commandTarget.value = null
  }

  function reset(): void {
    history.value = emptyHistory
    reveal.value = null
    focusMode.value = false
    activeLine.value = 1
  }

  return {
    preferences,
    mode,
    focusMode,
    history,
    reveal,
    actionsRequest,
    outlineRequest,
    activeLine,
    commandTarget,
    setCommandTarget,
    clearCommandTarget,
    canGoBack: computed(() => canStep(history.value, -1, exists)),
    canGoForward: computed(() => canStep(history.value, 1, exists)),
    setMode,
    setPreference,
    togglePreview: () => setMode(togglePreview(mode.value)),
    toggleSplit: () => setMode(toggleSplit(mode.value)),
    toggleFocusMode: () => (focusMode.value = !focusMode.value),
    requestActions: () => (actionsRequest.value += 1),
    requestOutline: () => (outlineRequest.value += 1),
    revealLine,
    goBack: () => go(-1),
    goForward: () => go(1),
    openLink,
    reset,
  }
})
