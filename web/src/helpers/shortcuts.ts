import type { ShortcutContext } from '@/commands/types'
import { hasCommandModifier, normalizeBinding, startsWithModKey } from './key_bindings'
import type { SequenceEntry } from './key_sequences'

/**
 * Custom shortcuts of this device (SPEC §8.9): for each changed command,
 * its bindings (an empty list disables it). Commands left out keep their
 * defaults.
 */
export type ShortcutOverrides = Record<string, string[]>

function parseJson(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? 'null')
  } catch {
    return null
  }
}

function validBindings(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const bindings = value.map((item) => (typeof item === 'string' ? normalizeBinding(item) : null))
  return bindings.every((binding): binding is string => binding !== null) ? bindings : null
}

/** Stored overrides, entries that are not valid binding lists dropped. */
export function parseShortcutOverrides(raw: string | null): ShortcutOverrides {
  const value = parseJson(raw)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const entries = Object.entries(value).map(([id, bindings]) => [id, validBindings(bindings)] as const)
  return Object.fromEntries(
    entries.filter((entry): entry is readonly [string, string[]] => entry[1] !== null)
  )
}

/** Overrides with one command changed (`null`: back to its defaults). */
export function withOverride(
  overrides: ShortcutOverrides,
  id: string,
  bindings: string[] | null
): ShortcutOverrides {
  const rest = Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== id))
  return bindings === null ? rest : { ...rest, [id]: bindings }
}

export interface BoundCommand {
  id: string
  context: ShortcutContext
  /** Bindings in effect (defaults or the user's). */
  bindings: readonly string[]
}

/**
 * Whether shortcuts of two contexts can fire on the same key press: the
 * same context, or `app`, which fires everywhere.
 */
export function contextsOverlap(a: ShortcutContext, b: ShortcutContext): boolean {
  return a === b || a === 'app' || b === 'app'
}

/** Two bindings clash when equal or when one starts the other (`g` and `g n`). */
export function bindingsClash(a: string, b: string): boolean {
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a]
  return longer === shorter || longer.startsWith(`${shorter} `)
}

export interface ShortcutConflict {
  commandId: string
  binding: string
}

/** The first other command whose bindings clash with `binding` in an overlapping context. */
export function findConflict(
  binding: string,
  target: { id: string; context: ShortcutContext },
  commands: readonly BoundCommand[]
): ShortcutConflict | null {
  const others = commands.filter(
    (command) => command.id !== target.id && contextsOverlap(command.context, target.context)
  )
  const clash = others
    .flatMap((command) => command.bindings.map((bound) => ({ commandId: command.id, binding: bound })))
    .find((candidate) => bindingsClash(candidate.binding, binding))
  return clash ?? null
}

/**
 * The first default binding of a command that would clash, once restored,
 * with a binding another command has now (the user gave that key away).
 */
export function defaultsConflict(
  command: { id: string; context: ShortcutContext; bindings: readonly string[] },
  commands: readonly BoundCommand[]
): ShortcutConflict | null {
  const clashes = command.bindings.map((binding) => findConflict(binding, command, commands))
  return clashes.find((clash) => clash !== null) ?? null
}

/**
 * Chords left to the browser, the text fields and the editor whatever the
 * context, so that no shortcut takes them away:
 * - editing everyone relies on: clipboard, select all, undo and redo, find;
 * - CodeMirror's own line keys (delete line, toggle comment);
 * - tabs and windows (new, close, quit): browsers never hand them to the page;
 * - on Apple platforms, the Ctrl (⌃) line-editing keys of every text field.
 */
export const reservedChords: ReadonlySet<string> = new Set([
  'mod+c',
  'mod+v',
  'mod+x',
  'mod+a',
  'mod+z',
  'mod+shift+z',
  'mod+y',
  'mod+f',
  'mod+shift+k',
  'mod+/',
  'mod+w',
  'mod+shift+w',
  'mod+n',
  'mod+shift+n',
  'mod+shift+t',
  'mod+q',
  'ctrl+a',
  'ctrl+b',
  'ctrl+d',
  'ctrl+e',
  'ctrl+f',
  'ctrl+h',
  'ctrl+k',
  'ctrl+n',
  'ctrl+p',
])

/** Keys that move the focus, activate or edit: never a shortcut on their own. */
const navigationKeys = new Set([
  'enter',
  'space',
  'tab',
  'escape',
  'backspace',
  'delete',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'home',
  'end',
  'pageup',
  'pagedown',
])

export type BindingProblem = 'reserved' | 'needsModifier' | 'navigationKey'

/**
 * Why a binding cannot be given to a command of this context, or `null`:
 * - `reserved`: it starts with a chord kept for editing or the browser
 *   (`reservedChords`); a second chord is free, as the first one goes first;
 * - `needsModifier`: in the editor, a key without Ctrl/Cmd or Alt types text;
 * - `navigationKey`: elsewhere, a sequence cannot start with a bare key that
 *   moves the focus or activates a control (Enter, Tab, arrows…), Shift
 *   included (Shift+Tab, Shift+arrows).
 */
export function bindingProblem(binding: string, context: ShortcutContext): BindingProblem | null {
  const first = binding.split(' ')[0] ?? ''
  if (reservedChords.has(first)) return 'reserved'
  if (hasCommandModifier(first)) return null
  if (context === 'editor') return 'needsModifier'
  return navigationKeys.has(first.split('+').at(-1) ?? '') ? 'navigationKey' : null
}

/**
 * The user's bindings for a command, when stored and still allowed in its
 * context (`bindingProblem`): an override saved before a rule existed, or
 * edited by hand (a bare `enter`), is ignored and the defaults apply.
 * `null`: no usable override.
 */
export function usableOverride(
  overrides: ShortcutOverrides,
  command: { id: string; context: ShortcutContext }
): string[] | null {
  const bindings = Object.hasOwn(overrides, command.id) ? overrides[command.id] : undefined
  if (!bindings) return null
  return bindings.every((binding) => bindingProblem(binding, command.context) === null) ? bindings : null
}

/**
 * Bindings that may fire on a key press outside the editor. While typing
 * in a field, `list` commands and bindings starting without Ctrl/Cmd are
 * left to the field.
 */
export function dispatchEntries<T extends BoundCommand>(
  commands: readonly T[],
  typing: boolean
): SequenceEntry<T>[] {
  return commands
    .filter((command) => command.context === 'app' || (command.context === 'list' && !typing))
    .flatMap((command) =>
      command.bindings
        .filter((binding) => !typing || startsWithModKey(binding))
        .map((binding) => ({ chords: binding.split(' '), value: command }))
    )
}
