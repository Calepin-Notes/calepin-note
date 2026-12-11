import type { StateCommand } from '@codemirror/state'
import type { KeyBinding } from '@codemirror/view'
import type { CommandInfo } from '@/commands/types'
import { codeMirrorKey } from '@/helpers/key_display'
import { startsWithModKey } from '@/helpers/key_bindings'
import { openAssistant } from './assistant'
import { toggleBold, toggleItalic } from './formatting'
import { cycleCase, joinSelectedLines, sortSelectedLines } from './line_commands'

/**
 * Customisable commands of the Markdown editor (SPEC §8.2, §8.9), run by
 * CodeMirror while the editor has the focus. CodeMirror's own bindings
 * (undo, search, cursors…) keep their keys.
 */
export interface EditorCommand extends CommandInfo {
  context: 'editor'
  /** Builds the CodeMirror command; some follow the app's language. */
  command: (locale: () => string) => StateCommand
}

export const editorCommands: readonly EditorCommand[] = [
  {
    id: 'format.bold',
    label: 'commands.format.bold',
    context: 'editor',
    bindings: ['mod+b'],
    command: () => toggleBold,
  },
  {
    id: 'format.italic',
    label: 'commands.format.italic',
    context: 'editor',
    bindings: ['mod+i'],
    command: () => toggleItalic,
  },
  {
    id: 'lines.join',
    label: 'commands.lines.join',
    context: 'editor',
    bindings: ['mod+alt+j'],
    command: () => joinSelectedLines,
  },
  {
    id: 'lines.sort',
    label: 'commands.lines.sort',
    context: 'editor',
    bindings: ['mod+alt+s'],
    command: sortSelectedLines,
  },
  {
    id: 'lines.cycleCase',
    label: 'commands.lines.cycleCase',
    context: 'editor',
    bindings: ['mod+alt+u'],
    command: cycleCase,
  },
  {
    id: 'assistant.edit',
    label: 'commands.assistant.edit',
    context: 'editor',
    bindings: ['mod+alt+a'],
    command: () => openAssistant,
  },
]

/** An app-wide command as the editor sees it: its bindings, and whether it can run now. */
export interface ClaimedAppCommand {
  bindings: readonly string[]
  enabled: () => boolean
}

export interface EditorKeymapSource {
  /** Bindings in effect for a command (defaults or the user's). */
  bindingsOf: (command: CommandInfo) => readonly string[]
  locale: () => string
  /** App-wide commands: their bindings holding Ctrl/Cmd win over the editor's own keys. */
  appCommands: readonly ClaimedAppCommand[]
}

/**
 * The editor's keymap: app-wide shortcuts first, then the editor commands
 * with the user's bindings. An app shortcut is claimed only while its
 * command can run: CodeMirror then does nothing with the key, which goes on
 * to the app's handler on `window` (`useKeyboardShortcuts`, which runs it:
 * running it here too would run it twice). Otherwise CodeMirror keeps its
 * own binding (Mod-[ and Mod-] indent without history to go through).
 */
export function editorKeyBindings(source: EditorKeymapSource): KeyBinding[] {
  const claimed = source.appCommands.flatMap((command) =>
    command.bindings
      .filter(startsWithModKey)
      .map((binding) => ({ key: codeMirrorKey(binding), run: () => command.enabled() }))
  )
  const own = editorCommands.flatMap((command) =>
    source
      .bindingsOf(command)
      .map((binding) => ({ key: codeMirrorKey(binding), run: command.command(source.locale) }))
  )
  return [...claimed, ...own]
}
