import { closeBracketsKeymap, completionKeymap, startCompletion } from '@codemirror/autocomplete'
import {
  addCursorAbove,
  addCursorBelow,
  copyLineDown,
  copyLineUp,
  cursorMatchingBracket,
  defaultKeymap,
  deleteLine,
  historyKeymap,
  indentLess,
  indentMore,
  indentSelection,
  insertBlankLine,
  moveLineDown,
  moveLineUp,
  redo,
  redoSelection,
  selectLine,
  selectParentSyntax,
  toggleBlockComment,
  toggleComment,
  toggleTabFocusMode,
  undo,
  undoSelection,
} from '@codemirror/commands'
import {
  findNext,
  findPrevious,
  gotoLine,
  openSearchPanel,
  searchKeymap,
  selectNextOccurrence,
  selectSelectionMatches,
} from '@codemirror/search'
import { Prec, type Extension } from '@codemirror/state'
import { keymap, type Command, type KeyBinding } from '@codemirror/view'
import type { CommandInfo } from '@/commands/types'
import { hasCommandModifier } from '@/helpers/key_bindings'
import { bindingFromCodeMirror, keyPlatform, type KeyPlatform } from '@/helpers/key_display'
import { bindingsClash } from '@/helpers/shortcuts'
import { claimSharedKeys, claimShortcuts } from './plugin_keys'

/** A command CodeMirror brings with its own keys (undo, search, cursors…). */
export interface BuiltInCommand extends CommandInfo {
  context: 'editor'
  run: Command
  /** Where its keys work, in CodeMirror's terms (default: the text). */
  scope?: string
}

/** One key of CodeMirror's keymaps, the `Shift-` variants apart. */
interface BuiltInKey {
  key: string
  /** The same key as the app writes it (`mod+shift+k`). */
  binding: string
  run: Command
  source: KeyBinding
}

/** The built-in commands the user may give other keys (SPEC §8.9), in the order of the list. */
const customizable: readonly (readonly [name: string, run: Command])[] = [
  ['undo', undo],
  ['redo', redo],
  ['undoSelection', undoSelection],
  ['redoSelection', redoSelection],
  ['find', openSearchPanel],
  ['findNext', findNext],
  ['findPrevious', findPrevious],
  ['gotoLine', gotoLine],
  ['selectNextOccurrence', selectNextOccurrence],
  ['selectAllOccurrences', selectSelectionMatches],
  ['addCursorAbove', addCursorAbove],
  ['addCursorBelow', addCursorBelow],
  ['selectLine', selectLine],
  ['selectParent', selectParentSyntax],
  ['moveLineUp', moveLineUp],
  ['moveLineDown', moveLineDown],
  ['copyLineUp', copyLineUp],
  ['copyLineDown', copyLineDown],
  ['insertLine', insertBlankLine],
  ['deleteLine', deleteLine],
  ['indentLess', indentLess],
  ['indentMore', indentMore],
  ['indentSelection', indentSelection],
  ['matchingBracket', cursorMatchingBracket],
  ['toggleComment', toggleComment],
  ['toggleBlockComment', toggleBlockComment],
  ['complete', startCompletion],
  ['toggleTabFocus', toggleTabFocusMode],
]

function keysOf(bindings: readonly KeyBinding[], platform: KeyPlatform): BuiltInKey[] {
  return bindings.flatMap((source) => {
    const key = source[platform] ?? source.key
    if (!key) return []
    const entry = (name: string, run: Command | undefined): BuiltInKey[] =>
      run ? [{ key: name, binding: bindingFromCodeMirror(name, platform), run, source }] : []
    return [...entry(key, source.run), ...entry(`Shift-${key}`, source.shift)]
  })
}

/** The completion list's keys go ahead of every other one, as CodeMirror places them. */
const completionKeys = (platform: KeyPlatform) => keysOf(completionKeymap, platform)

const textKeys = (platform: KeyPlatform) =>
  keysOf([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap], platform)

const allKeys = (platform: KeyPlatform) => [...textKeys(platform), ...completionKeys(platform)]

/** The customisable built-in commands, with CodeMirror's keys for the platform as defaults. */
export function builtInCommandsOf(platform: KeyPlatform): BuiltInCommand[] {
  const keys = allKeys(platform)
  return customizable.map(([name, run]) => {
    const own = keys.filter((key) => key.run === run)
    return {
      id: `codemirror.${name}`,
      label: `commands.codemirror.${name}`,
      context: 'editor',
      bindings: [...new Set(own.map((key) => key.binding))],
      run,
      scope: own.find((key) => key.source.scope)?.source.scope,
    }
  })
}

/**
 * Keys with Ctrl/Cmd or Alt that move the cursor or delete text (Ctrl+←,
 * ⌥⌫, ⌃A…): not customisable, and never given to another command.
 */
export function textEditingKeysOf(platform: KeyPlatform): string[] {
  const commands = new Set(customizable.map(([, run]) => run))
  const keys = allKeys(platform).filter((key) => !commands.has(key.run) && hasCommandModifier(key.binding))
  return [...new Set(keys.map((key) => key.binding))]
}

export const builtInCommands: readonly BuiltInCommand[] = builtInCommandsOf(keyPlatform(navigator))
export const textEditingKeys: readonly string[] = textEditingKeysOf(keyPlatform(navigator))

/**
 * Keys on which the browser undoes and redoes by itself. CodeMirror's
 * history answers that too (`beforeinput`), so a key taken away from the
 * command would still work: it is then made to do nothing.
 */
function nativeHistoryKeys(customized: ReadonlySet<Command>, platform: KeyPlatform): KeyBinding[] {
  const redoKeys = platform === 'mac' ? ['Mod-Shift-z'] : ['Mod-y', 'Mod-Shift-z']
  const keys = [...(customized.has(undo) ? ['Mod-z'] : []), ...(customized.has(redo) ? redoKeys : [])]
  return keys.map((key) => ({ key, run: () => true }))
}

/** What the user's shortcuts change in the built-in keys. */
export interface BuiltInKeyChanges {
  /** Built-in commands given other keys, or none: CodeMirror's keys for them are left out. */
  customized: ReadonlySet<Command>
  /** Bindings of the user's keymap, ahead of the built-in keys. */
  bindings: readonly string[]
}

/**
 * CodeMirror's keys, without those of the commands the user changed. A key
 * that starts one of the user's sequences is left out too: CodeMirror
 * throws when a key is both a shortcut and the start of another.
 */
export function builtInKeymap(
  changes: BuiltInKeyChanges,
  platform: KeyPlatform = keyPlatform(navigator)
): Extension {
  const sequences = changes.bindings.filter((binding) => binding.includes(' '))
  const startsSequence = (binding: string) => sequences.some((sequence) => bindingsClash(sequence, binding))
  const keptKeys = (keys: readonly BuiltInKey[]): BuiltInKey[] =>
    keys.filter((key) => !changes.customized.has(key.run)).filter((key) => !startsSequence(key.binding))
  const kept = (keys: readonly BuiltInKey[]): KeyBinding[] =>
    keptKeys(keys).map(({ key, run, source }) => ({
      key,
      run,
      scope: source.scope,
      preventDefault: source.preventDefault,
      stopPropagation: source.stopPropagation,
    }))
  const silenced = nativeHistoryKeys(changes.customized, platform).filter(
    ({ key = '' }) => !startsSequence(bindingFromCodeMirror(key, platform))
  )
  const listed = new Set(customizable.map(([, run]) => run))
  const bindingsOf = (keys: readonly BuiltInKey[]) => keys.map((key) => key.binding)
  const inEffect = keptKeys(allKeys(platform))
  return [
    Prec.highest(keymap.of(kept(completionKeys(platform)))),
    keymap.of([...kept(textKeys(platform)), ...silenced]),
    claimShortcuts(bindingsOf(inEffect.filter((key) => listed.has(key.run)))),
    claimSharedKeys(bindingsOf(inEffect.filter((key) => !listed.has(key.run)))),
    claimSharedKeys(silenced.map(({ key = '' }) => bindingFromCodeMirror(key, platform))),
  ]
}
