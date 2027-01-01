import type { StateCommand } from '@codemirror/state'
import type { Command, KeyBinding } from '@codemirror/view'
import type { CommandInfo } from '@/commands/types'
import { codeMirrorKey } from '@/helpers/key_display'
import { startsWithModKey } from '@/helpers/key_bindings'
import { withoutShadowedSequences } from '@/helpers/shortcuts'
import { openAssistant } from './assistant'
import type { BuiltInCommand, BuiltInKeyChanges } from './built_in_keys'
import { convertList, toggleBold, toggleItalic } from './formatting'
import { cycleCase, joinSelectedLines, sortSelectedLines } from './line_commands'

/**
 * Customisable commands of the Markdown editor (SPEC §8.2, §8.9), run by
 * CodeMirror while the editor has the focus. CodeMirror's own commands
 * (undo, search, cursors…) are in `built_in_keys.ts`.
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
    id: 'format.bullet',
    label: 'commands.format.bullet',
    context: 'editor',
    bindings: [],
    command: () => convertList('bullet'),
  },
  {
    id: 'format.ordered',
    label: 'commands.format.ordered',
    context: 'editor',
    bindings: [],
    command: () => convertList('ordered'),
  },
  {
    id: 'format.task',
    label: 'commands.format.task',
    context: 'editor',
    bindings: [],
    command: () => convertList('task'),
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
  /** Built-in commands given other keys by the user (none: the command has no key). */
  customizedBuiltIns: readonly BuiltInCommand[]
}

/** The editor's customisable keys, and what they change in CodeMirror's own. */
export interface EditorKeys {
  bindings: readonly KeyBinding[]
  builtIn: BuiltInKeyChanges
}

/**
 * The editor's keymap: app-wide shortcuts first, then the editor commands
 * and the built-in ones the user changed, with the user's bindings. An app
 * shortcut is claimed only while its command can run: CodeMirror then does
 * nothing with the key, which goes on to the app's handler on `window`
 * (`useKeyboardShortcuts`, which runs it: running it here too would run it
 * twice). Otherwise CodeMirror keeps its own binding (Mod-[ and Mod-] indent
 * without history to go through).
 *
 * Saved shortcuts may hold a key that also starts a sequence (a default
 * restored or added since): the sequence is then left out.
 */
export function editorKeys(source: EditorKeymapSource): EditorKeys {
  const claimed = source.appCommands.flatMap((command) =>
    command.bindings.filter(startsWithModKey).map((binding) => ({ binding, run: () => command.enabled() }))
  )
  const own = editorCommands.flatMap((command) =>
    source.bindingsOf(command).map((binding) => ({ binding, run: command.command(source.locale) }))
  )
  const builtIn = source.customizedBuiltIns.flatMap((command) =>
    source.bindingsOf(command).map((binding) => ({ binding, run: command.run, scope: command.scope }))
  )
  const all = withoutShadowedSequences<Omit<KeyBinding, 'key'> & { binding: string }>([
    ...claimed,
    ...own,
    ...builtIn,
  ])
  return {
    bindings: all.map(({ binding, ...rest }) => ({ ...rest, key: codeMirrorKey(binding) })),
    builtIn: {
      customized: new Set<Command>(source.customizedBuiltIns.map((command) => command.run)),
      bindings: all.map(({ binding }) => binding),
    },
  }
}
