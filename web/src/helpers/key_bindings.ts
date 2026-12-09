/**
 * Key binding strings of the customisable shortcuts (SPEC §8.9). A binding
 * is one chord or a sequence of two separated by a space (`g n`,
 * `mod+k mod+s`); a chord is optional modifiers then one key, joined by `+`
 * (`mod+shift+d`). Shift only shows with letters and named keys: for `?` or
 * `!` it is part of the character itself, so a binding works whatever the
 * keyboard layout needs to type it.
 *
 * `mod` follows CodeMirror's `Mod-`: Ctrl on Windows and Linux, Cmd (and
 * only Cmd) on Apple platforms. There, Ctrl is a key of its own, `ctrl`
 * (⌃): Ctrl+E or Ctrl+K are line-editing keys of every text field and must
 * not run Cmd shortcuts. Elsewhere, `ctrl` is never produced (Ctrl is `mod`)
 * and the Windows/Super key is left to the system.
 */
export type Modifier = 'ctrl' | 'mod' | 'alt' | 'shift'

const modifierOrder: readonly Modifier[] = ['ctrl', 'mod', 'alt', 'shift']

/** Longest sequence a binding may hold (`mod+k mod+s`), recorder included. */
export const maxChords = 2

/** Keys that only modify others: pressing one alone is not a chord. */
const modifierKeyNames = new Set([
  'Control',
  'Meta',
  'Alt',
  'AltGraph',
  'Shift',
  'CapsLock',
  'OS',
  'Fn',
  'Hyper',
  'Super',
])

/** Event keys that cannot be told apart (dead keys of composed characters). */
const unusableKeys = new Set(['Dead', 'Unidentified', 'Process'])

/** Names used in binding strings for keys a chord cannot spell as-is. */
const keyAliases: Record<string, string> = { ' ': 'space', '+': 'plus' }

export interface ChordEvent {
  key: string
  code?: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  /** AltGr held (Windows reports it as Ctrl+Alt): the user may be typing a character. */
  getModifierState?: (key: string) => boolean
}

export function isModifierKey(key: string): boolean {
  return modifierKeyNames.has(key)
}

/** Whether shift is meaningful for this key name (letters and named keys). */
function keepsShift(key: string): boolean {
  return key.length > 1 || key.toLowerCase() !== key.toUpperCase()
}

/** The letter or digit of a physical key (`KeyK` → `k`), or `null`. */
function keyFromCode(code: string | undefined): string | null {
  const match = /^(?:Key([A-Z])|Digit(\d))$/.exec(code ?? '')
  return match ? (match[1] ?? match[2] ?? '').toLowerCase() : null
}

function isAltGraph(event: ChordEvent): boolean {
  return event.getModifierState?.('AltGraph') ?? false
}

/**
 * Whether AltGr (or Ctrl+Alt, the same on Windows) typed a character of its
 * own (`ś` on Polish, `€` on AZERTY) rather than making a shortcut. The key
 * is a plain letter or digit when the layout has nothing on AltGr for it:
 * the one of its physical key, or any ASCII one (AZERTY's A sits on `KeyQ`).
 */
export function typesCharacter(event: ChordEvent): boolean {
  if (!isAltGraph(event)) return false
  const key = event.key.toLowerCase()
  return key !== keyFromCode(event.code) && !/^[a-z0-9]$/.test(key)
}

/** One character outside ASCII (`л` on Russian, `κ` on Greek, `∆` with Alt on macOS). */
function isNonAsciiCharacter(key: string): boolean {
  return [...key].length === 1 && /[^\u0000-\u007f]/u.test(key)
}

/**
 * Whether the key is read from its physical position: Alt (not AltGr) on
 * macOS types another character, and a non-Latin layout gives `л` for
 * Ctrl+K, which must still make `mod+k` (CodeMirror matches it by key code).
 * A character AltGr types on purpose stays as it is.
 */
function readsKeyFromCode(event: ChordEvent): boolean {
  if (event.altKey && !isAltGraph(event)) return true
  const commandHeld = event.ctrlKey || event.metaKey || event.altKey
  return commandHeld && isNonAsciiCharacter(event.key) && !typesCharacter(event)
}

/**
 * The key name of a press. The physical key is tried first: on macOS,
 * Option makes a dead key of some letters (Cmd+Option+N gives `Dead`, the
 * tilde), which still makes `mod+alt+n`.
 */
function eventKeyName(event: ChordEvent): string | null {
  const fromCode = readsKeyFromCode(event) ? keyFromCode(event.code) : null
  if (fromCode) return fromCode
  if (unusableKeys.has(event.key) || event.key === '') return null
  return (keyAliases[event.key] ?? event.key).toLowerCase()
}

function joinChord(modifiers: ReadonlySet<Modifier>, key: string): string {
  return [...modifierOrder.filter((modifier) => modifiers.has(modifier)), key].join('+')
}

/** Ctrl, Cmd and Alt held, as modifiers of the platform (see `Modifier`). */
function commandModifiers(event: ChordEvent, apple: boolean): Modifier[] {
  if (typesCharacter(event)) return []
  const held: Record<Exclude<Modifier, 'shift'>, boolean> = {
    ctrl: apple && event.ctrlKey,
    mod: apple ? event.metaKey : event.ctrlKey,
    alt: event.altKey,
  }
  return modifierOrder.filter((modifier) => modifier !== 'shift' && held[modifier])
}

/**
 * The chord a key press makes on the platform (`apple`: macOS, iOS), or
 * `null` for a lone modifier, a key that cannot be identified, or the
 * Windows/Super key, left to the system.
 */
export function chordFromEvent(event: ChordEvent, apple: boolean): string | null {
  if (isModifierKey(event.key) || (!apple && event.metaKey)) return null
  const key = eventKeyName(event)
  if (!key) return null
  const modifiers = new Set(commandModifiers(event, apple))
  if (event.shiftKey && keepsShift(key)) modifiers.add('shift')
  return joinChord(modifiers, key)
}

function isModifier(part: string): part is Modifier {
  return (modifierOrder as readonly string[]).includes(part)
}

/** Canonical form of a chord, or `null` when it is not one. */
export function normalizeChord(text: string): string | null {
  const parts = text.trim().toLowerCase().split('+')
  const key = parts.at(-1) ?? ''
  const modifiers = parts.slice(0, -1)
  if (key === '' || isModifier(key) || !modifiers.every(isModifier)) return null
  if (new Set(modifiers).size !== modifiers.length) return null
  return joinChord(new Set(modifiers), key)
}

/** Chords of a binding in canonical form, or `null` when it is invalid. */
export function parseBinding(text: string): string[] | null {
  const chords = text.trim().split(/\s+/).map(normalizeChord)
  if (chords.length === 0 || chords.length > maxChords) return null
  return chords.every((chord): chord is string => chord !== null) ? chords : null
}

/** Canonical binding string, or `null` when it is invalid. */
export function normalizeBinding(text: string): string | null {
  return parseBinding(text)?.join(' ') ?? null
}

/**
 * Whether a chord holds Ctrl/Cmd (`mod`, or `ctrl` on Apple platforms): it
 * can fire while typing without inserting text.
 */
export function hasModKey(chord: string): boolean {
  const parts = chord.split('+')
  return parts.includes('mod') || parts.includes('ctrl')
}

/** Whether a chord holds Ctrl/Cmd or Alt (needed to bind a key inside the editor). */
export function hasCommandModifier(chord: string): boolean {
  return hasModKey(chord) || chord.split('+').includes('alt')
}

/** Whether a binding begins with a chord holding Ctrl/Cmd. */
export function startsWithModKey(binding: string): boolean {
  return hasModKey(binding.split(' ')[0] ?? '')
}
