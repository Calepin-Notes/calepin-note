/**
 * Key binding strings of the customisable shortcuts (SPEC §8.9). A binding
 * is one or more chords separated by spaces (`g n`, `mod+k mod+s`); a chord
 * is optional modifiers then one key, joined by `+` (`mod+shift+d`). `mod`
 * is Ctrl on Windows and Linux, Cmd on macOS. Shift only shows with letters
 * and named keys: for `?` or `!` it is part of the character itself, so a
 * binding works whatever the keyboard layout needs to type it.
 */
export type Modifier = 'mod' | 'alt' | 'shift'

const modifierOrder: readonly Modifier[] = ['mod', 'alt', 'shift']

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
  /** AltGr held (Windows reports it as Ctrl+Alt) means the user is typing a character. */
  getModifierState?: (key: string) => boolean
}

export function isModifierKey(key: string): boolean {
  return modifierKeyNames.has(key)
}

/** Whether shift is meaningful for this key name (letters and named keys). */
function keepsShift(key: string): boolean {
  return key.length > 1 || key.toLowerCase() !== key.toUpperCase()
}

/**
 * With Alt, macOS types another character (Alt+J gives "∆"): the physical
 * letter or digit is read from the key code instead.
 */
function keyFromCode(code: string | undefined): string | null {
  const match = /^(?:Key([A-Z])|Digit(\d))$/.exec(code ?? '')
  return match ? (match[1] ?? match[2] ?? '').toLowerCase() : null
}

function isAltGraph(event: ChordEvent): boolean {
  return event.getModifierState?.('AltGraph') ?? false
}

function eventKeyName(event: ChordEvent): string | null {
  if (unusableKeys.has(event.key) || event.key === '') return null
  const fromCode = event.altKey && !isAltGraph(event) ? keyFromCode(event.code) : null
  const key = fromCode ?? keyAliases[event.key] ?? event.key
  return key.toLowerCase()
}

function joinChord(modifiers: ReadonlySet<Modifier>, key: string): string {
  return [...modifierOrder.filter((modifier) => modifiers.has(modifier)), key].join('+')
}

/**
 * The chord a key press makes, or `null` for a lone modifier or a key that
 * cannot be identified.
 */
export function chordFromEvent(event: ChordEvent): string | null {
  if (isModifierKey(event.key)) return null
  const key = eventKeyName(event)
  if (!key) return null
  const typing = isAltGraph(event)
  const modifiers = new Set<Modifier>()
  if (!typing && (event.ctrlKey || event.metaKey)) modifiers.add('mod')
  if (!typing && event.altKey) modifiers.add('alt')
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
  if (chords.length === 0 || chords.length > 3) return null
  return chords.every((chord): chord is string => chord !== null) ? chords : null
}

/** Canonical binding string, or `null` when it is invalid. */
export function normalizeBinding(text: string): string | null {
  return parseBinding(text)?.join(' ') ?? null
}

/** Whether a chord holds Ctrl/Cmd (it can fire while typing without inserting text). */
export function hasModKey(chord: string): boolean {
  return chord.split('+').includes('mod')
}

/** Whether a binding begins with a chord holding Ctrl/Cmd. */
export function startsWithModKey(binding: string): boolean {
  return hasModKey(binding.split(' ')[0] ?? '')
}
