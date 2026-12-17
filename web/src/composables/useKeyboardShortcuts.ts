import { computed, onBeforeUnmount, onMounted } from 'vue'
import type { AppCommand } from '@/commands/types'
import { chordFromEvent } from '@/helpers/key_bindings'
import { isApplePlatform } from '@/helpers/key_display'
import { createSequenceMatcher, resolveSequence } from '@/helpers/key_sequences'
import { isComposingKey, isTextEntryTarget } from '@/helpers/keyboard'
import { dispatchEntries } from '@/helpers/shortcuts'
import { isPluginCommandId } from '@/helpers/plugin_contributions'
import { useCommands } from './useCommands'

/**
 * Runs the app and list commands from the keyboard (SPEC §8.9), with the
 * user's bindings and multi-key sequences. Editor commands are CodeMirror's
 * (see `useEditorKeymap`). Mounted with the notes screen only: the settings
 * page never triggers them.
 *
 * - a modal dialog has the keyboard: nothing changes behind it;
 * - while typing in a field, or with a popover open, only `app` bindings
 *   holding Ctrl/Cmd fire;
 * - keys of an input method composition are never shortcuts;
 * - a held key runs its command once (its repeats are swallowed);
 * - a command that cannot run now (no open note…) leaves its keys to the
 *   browser (Ctrl/Cmd+P prints without a note).
 *
 * `only` restricts the keys to some commands (the note window of the
 * desktop app has no list, sidebar or palette); the plugins' commands stay
 * (their buttons show there too).
 */
export function useKeyboardShortcuts(only: readonly string[] | null = null) {
  const { app: all, bound, isEnabled } = useCommands()
  const app = computed(() =>
    only
      ? all.value.filter((command) => only.includes(command.id) || isPluginCommandId(command.id))
      : all.value
  )
  const matcher = createSequenceMatcher()
  const apple = isApplePlatform(navigator)

  function entriesFor(target: EventTarget | null) {
    const available = bound(app.value.filter((command) => isEnabled(command)))
    return dispatchEntries(available, isTextEntryTarget(target) || isPopoverOpen(target))
  }

  function onKeydown(event: KeyboardEvent): void {
    if (isComposingKey(event)) return
    if (isModalOpen(event.target)) return matcher.reset()
    const chord = chordFromEvent(event, apple)
    if (!chord) return
    if (event.repeat) return swallowRepeat(event, chord)
    const result = matcher.press<AppCommand>(chord, entriesFor(event.target))
    if (result.kind === 'none') return
    event.preventDefault()
    if (result.kind === 'match') void result.value.run()
  }

  /** A held shortcut does not run again, nor reach the browser (Ctrl+P would print). */
  function swallowRepeat(event: KeyboardEvent, chord: string): void {
    if (resolveSequence([chord], entriesFor(event.target)).kind === 'match') event.preventDefault()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/*
 * The two checks below read the live document, hence kept here rather than
 * in a pure helper.
 */

/** Whether a modal dialog is open or the key was pressed inside one. */
function isModalOpen(target: EventTarget | null): boolean {
  const insideDialog = target instanceof Element && target.closest('dialog') !== null
  return insideDialog || document.querySelector('dialog[open]') !== null
}

/** Whether a non-modal popover (`BasePopover`) is open or has the focus. */
function isPopoverOpen(target: EventTarget | null): boolean {
  const insidePopover = target instanceof Element && target.closest('[role="dialog"]') !== null
  return insidePopover || document.querySelector('[role="dialog"]') !== null
}
