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

/**
 * The bindings without the sequences whose first keys are a binding of
 * their own (`mod+i x` next to `mod+i`): the shorter one wins, as in
 * `resolveSequence`. CodeMirror refuses a keymap holding both, and no key
 * of the editor would work.
 */
export function withoutShadowedSequences<T extends { binding: string }>(entries: readonly T[]): T[] {
  const bindings = new Set(entries.map((entry) => entry.binding))
  return entries.filter(({ binding }) => {
    const chords = binding.split(' ')
    return !chords.some((_, index) => index > 0 && bindings.has(chords.slice(0, index).join(' ')))
  })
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

/** F1 to F24: they type nothing, so they need no modifier. */
const functionKey = /^f\d{1,2}$/

/** Leads from the text to the toolbar on screen: formatting, table, or format of a pasted link. */
export const toolbarKey = 'alt+f10'

/**
 * Keys the editor binds for itself, absent from the shortcut list. A new one
 * goes here (checked by `setup.spec.ts`): CodeMirror throws at every key
 * press when a key is both a shortcut and the start of a sequence.
 */
const reservedEditorKeys: readonly string[] = [toolbarKey]

/**
 * Why a binding cannot be given to a command of this context, or `null`:
 * - `reserved`: where the editor is concerned, one of its own keys or a
 *   sequence starting with it;
 * - `needsModifier`: in the editor, a key without Ctrl/Cmd or Alt types text
 *   (F1 to F12 do not);
 * - `navigationKey`: elsewhere, a sequence cannot start with a bare key that
 *   moves the focus or activates a control (Enter, Tab, arrows…), Shift
 *   included (Shift+Tab, Shift+arrows).
 */
export function bindingProblem(
  binding: string,
  context: ShortcutContext
): 'reserved' | 'needsModifier' | 'navigationKey' | null {
  const reserved = reservedEditorKeys.some((key) => bindingsClash(key, binding))
  if (reserved && contextsOverlap(context, 'editor')) return 'reserved'
  const first = binding.split(' ')[0] ?? ''
  if (hasCommandModifier(first)) return null
  const key = first.split('+').at(-1) ?? ''
  if (context === 'editor') return functionKey.test(key) ? null : 'needsModifier'
  return navigationKeys.has(key) ? 'navigationKey' : null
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

/**
 * Plugin commands (desktop app, #211) without the default bindings already
 * taken: by the app's commands (with the user's bindings) or by a plugin
 * command listed before. The app's shortcuts always win; the command stays
 * in the palette, and the user may give it another key.
 */
export function withoutTakenBindings<T extends BoundCommand>(
  commands: readonly T[],
  taken: readonly BoundCommand[]
): T[] {
  return commands.reduce<{ kept: T[]; taken: BoundCommand[] }>(
    (state, command) => {
      const bindings = command.bindings.filter(
        (binding) => findConflict(binding, command, state.taken) === null
      )
      const kept = { ...command, bindings }
      return { kept: [...state.kept, kept], taken: [...state.taken, kept] }
    },
    { kept: [], taken: [...taken] }
  ).kept
}
