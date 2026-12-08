import { onBeforeUnmount, onMounted } from 'vue'
import type { AppCommand } from '@/commands/types'
import { chordFromEvent } from '@/helpers/key_bindings'
import { createSequenceMatcher } from '@/helpers/key_sequences'
import { isTextEntryTarget } from '@/helpers/keyboard'
import { dispatchEntries } from '@/helpers/shortcuts'
import { useCommands } from './useCommands'

/**
 * Runs the app and list commands from the keyboard (SPEC §8.9), with the
 * user's bindings and multi-key sequences. Editor commands are CodeMirror's
 * (see `useEditorKeymap`). Mounted with the notes screen only: the settings
 * page never triggers them.
 *
 * - a modal dialog has the keyboard: nothing changes behind it;
 * - while typing in a field, only `app` bindings holding Ctrl/Cmd fire;
 * - a command that cannot run now (no open note…) leaves its keys to the
 *   browser (Ctrl/Cmd+P prints without a note).
 */
export function useKeyboardShortcuts() {
  const { app, bound, isEnabled } = useCommands()
  const matcher = createSequenceMatcher()

  function onKeydown(event: KeyboardEvent): void {
    if (isDialogOpen(event.target)) return matcher.reset()
    const chord = chordFromEvent(event)
    if (!chord) return
    const available = bound(app.filter((command) => isEnabled(command)))
    const result = matcher.press<AppCommand>(
      chord,
      dispatchEntries(available, isTextEntryTarget(event.target))
    )
    if (result.kind === 'none') return
    event.preventDefault()
    if (result.kind === 'match') void result.value.run()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/**
 * Whether a modal dialog is open or the key was pressed inside one. Reads the
 * live document, hence kept here rather than in a pure helper.
 */
function isDialogOpen(target: EventTarget | null): boolean {
  const insideDialog = target instanceof Element && target.closest('dialog') !== null
  return insideDialog || document.querySelector('dialog[open]') !== null
}
