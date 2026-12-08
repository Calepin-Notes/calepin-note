import type { StateCommand } from '@codemirror/state'
import type { KeyBinding } from '@codemirror/view'
import type { CommandInfo } from '@/commands/types'
import { codeMirrorKey } from '@/helpers/key_display'
import { startsWithModKey } from '@/helpers/key_bindings'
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
]

export interface EditorKeymapSource {
  /** Bindings in effect for a command (defaults or the user's). */
  bindingsOf: (command: CommandInfo) => readonly string[]
  locale: () => string
  /** Bindings of app-wide commands holding Ctrl/Cmd: they win over the editor's own keys. */
  appBindings: readonly string[]
}

/**
 * The editor's keymap: app-wide shortcuts first, claimed so that
 * CodeMirror does nothing with them (the app runs them), then the
 * editor commands with the user's bindings.
 */
export function editorKeyBindings(source: EditorKeymapSource): KeyBinding[] {
  const claimed = source.appBindings
    .filter(startsWithModKey)
    .map((binding) => ({ key: codeMirrorKey(binding), run: () => true }))
  const own = editorCommands.flatMap((command) =>
    source
      .bindingsOf(command)
      .map((binding) => ({ key: codeMirrorKey(binding), run: command.command(source.locale) }))
  )
  return [...claimed, ...own]
}
