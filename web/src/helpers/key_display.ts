import { normalizeBinding, type Modifier } from './key_bindings'

/**
 * How a binding is shown (⌘⇧D on macOS, Ctrl+Shift+D elsewhere) and how
 * it is handed to CodeMirror (`Mod-Shift-d`). Named keys are shown as
 * symbols, which need no translation.
 */
interface NavigatorLike {
  userAgent: string
  userAgentData?: { platform?: string }
  maxTouchPoints?: number
}

export function isApplePlatform(nav: NavigatorLike): boolean {
  const platform = nav.userAgentData?.platform ?? nav.userAgent
  return /mac|iphone|ipad|ipod/i.test(platform)
}

/**
 * A Mac computer, not an iPhone or an iPad. Their user agents say « like Mac
 * OS X », and an iPad asking for desktop sites says « Macintosh »: they are
 * told apart by their name or their touch screen.
 */
export function isMacComputer(nav: NavigatorLike): boolean {
  const platform = nav.userAgentData?.platform ?? nav.userAgent
  const isPhoneOrTablet = /iphone|ipad|ipod/i.test(platform) || (nav.maxTouchPoints ?? 0) > 1
  return /mac/i.test(platform) && !isPhoneOrTablet
}

/** Platform names of CodeMirror's keymaps, whose bindings may differ on each. */
export type KeyPlatform = 'mac' | 'win' | 'linux'

export function keyPlatform(nav: NavigatorLike): KeyPlatform {
  if (isApplePlatform(nav)) return 'mac'
  return /linux|x11/i.test(nav.userAgentData?.platform ?? nav.userAgent) ? 'linux' : 'win'
}

/** On Apple platforms `ctrl` is the Control key (⌃), apart from Cmd (⌘). */
const appleModifiers: Record<Modifier, string> = { ctrl: '⌃', mod: '⌘', alt: '⌥', shift: '⇧' }
const otherModifiers: Record<Modifier, string> = { ctrl: 'Ctrl', mod: 'Ctrl', alt: 'Alt', shift: 'Shift' }

const keySymbols: Record<string, string> = {
  space: '␣',
  plus: '+',
  enter: '↵',
  escape: 'Esc',
  tab: '⇥',
  backspace: '⌫',
  delete: '⌦',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  home: '⇱',
  end: '⇲',
  pageup: '⇞',
  pagedown: '⇟',
}

function keyLabel(key: string): string {
  return keySymbols[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
}

/** One chord as shown to the user. */
export function formatChord(chord: string, apple: boolean): string {
  const parts = chord.split('+')
  const key = keyLabel(parts.at(-1) ?? '')
  const names = apple ? appleModifiers : otherModifiers
  const modifiers = parts.slice(0, -1).map((part) => names[part as Modifier] ?? part)
  return [...modifiers, key].join(apple ? '' : '+')
}

/** The chords of a binding as shown to the user, one string per chord. */
export function formatBinding(binding: string, apple: boolean): string[] {
  return binding.split(' ').map((chord) => formatChord(chord, apple))
}

const ariaModifiers: Record<Modifier, string> = {
  ctrl: 'Control',
  mod: 'Control',
  alt: 'Alt',
  shift: 'Shift',
}

/**
 * A binding in the notation of `aria-keyshortcuts` (`Control+Shift+D`).
 * `undefined` without one, and for a sequence of keys, which the attribute
 * cannot tell.
 */
export function ariaKeyShortcuts(binding: string | undefined, apple: boolean): string | undefined {
  if (!binding || binding.includes(' ')) return undefined
  const parts = binding.split('+')
  const names = apple ? { ...ariaModifiers, mod: 'Meta' } : ariaModifiers
  const modifiers = parts.slice(0, -1).map((part) => names[part as Modifier] ?? part)
  return [...modifiers, ariaKeyName(parts.at(-1) ?? '')].join('+')
}

/** Name of a key as `KeyboardEvent.key` gives it, which the attribute expects. */
function ariaKeyName(key: string): string {
  if (key === 'plus') return 'Plus'
  return key.length === 1 ? key.toUpperCase() : codeMirrorKeyName(key)
}

/** `mod` is CodeMirror's `Mod-` (Cmd on Apple platforms, Ctrl elsewhere); `ctrl` its `Ctrl-`. */
const codeMirrorModifiers: Record<Modifier, string> = {
  ctrl: 'Ctrl',
  mod: 'Mod',
  alt: 'Alt',
  shift: 'Shift',
}

const codeMirrorKeys: Record<string, string> = {
  space: 'Space',
  plus: '+',
  enter: 'Enter',
  escape: 'Escape',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  insert: 'Insert',
}

function codeMirrorKeyName(key: string): string {
  if (key.length === 1) return key
  if (/^f\d{1,2}$/.test(key)) return key.toUpperCase()
  return codeMirrorKeys[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
}

/** A binding in CodeMirror's key notation (multi-stroke bindings included). */
export function codeMirrorKey(binding: string): string {
  return binding
    .split(' ')
    .map((chord) => {
      const parts = chord.split('+')
      const modifiers = parts.slice(0, -1).map((part) => codeMirrorModifiers[part as Modifier])
      return [...modifiers, codeMirrorKeyName(parts.at(-1) ?? '')].join('-')
    })
    .join(' ')
}

/** A key told in words: the name of a translation, or a character read as it is. */
export type SpokenKey = { name: string; text?: undefined } | { text: string; name?: undefined }

/** Characters screen readers skip or read in the wrong language. */
const punctuationNames: Record<string, string> = {
  ',': 'comma',
  '.': 'period',
  ';': 'semicolon',
  ':': 'colon',
  '?': 'question',
  '!': 'exclamation',
  '/': 'slash',
  '\\': 'backslash',
  '|': 'verticalBar',
  '[': 'leftBracket',
  ']': 'rightBracket',
  '-': 'minus',
  '=': 'equal',
  "'": 'apostrophe',
  '`': 'backquote',
}

/** Names of `shortcuts.keys` for the modifiers of the platform. */
const appleModifierNames: Record<Modifier, string> = {
  ctrl: 'control',
  mod: 'command',
  alt: 'option',
  shift: 'shift',
}
const otherModifierNames: Record<Modifier, string> = {
  ctrl: 'control',
  mod: 'control',
  alt: 'alt',
  shift: 'shift',
}

function spokenKey(key: string): SpokenKey {
  const name = punctuationNames[key] ?? (Object.hasOwn(codeMirrorKeys, key) ? key : undefined)
  return name ? { name } : { text: key.charAt(0).toUpperCase() + key.slice(1) }
}

/** The keys of each chord of a binding, to be told in words (`shortcuts.keys`). */
export function spokenKeys(binding: string, apple: boolean): SpokenKey[][] {
  const names = apple ? appleModifierNames : otherModifierNames
  return binding.split(' ').map((chord) => {
    const parts = chord.split('+')
    const modifiers = parts.slice(0, -1).map((part) => ({ name: names[part as Modifier] }))
    return [...modifiers, spokenKey(parts.at(-1) ?? '')]
  })
}

/** Characters a binding string names instead: they are its separators. */
const characterKeys: Record<string, string> = { ' ': 'space', '+': 'plus' }

/** Character Shift types with a key of the US layout CodeMirror's keymaps are written for. */
const shiftedCharacters: Record<string, string> = { '\\': '|' }

function modifierFromCodeMirror(name: string, platform: KeyPlatform): Modifier {
  if (name === 'Alt') return 'alt'
  if (name === 'Shift') return 'shift'
  return name === 'Ctrl' && platform === 'mac' ? 'ctrl' : 'mod'
}

/**
 * A key of a CodeMirror keymap (`Shift-Mod-k`, `Alt-A`) as the app writes
 * and records it (`mod+shift+k`, `alt+shift+a`).
 */
export function bindingFromCodeMirror(key: string, platform: KeyPlatform): string {
  const parts = key.split(/-(?!$)/)
  const written = parts.at(-1) ?? ''
  const name = characterKeys[written] ?? written
  const modifiers = new Set(parts.slice(0, -1).map((part) => modifierFromCodeMirror(part, platform)))
  if (/^[A-Z]$/.test(name)) modifiers.add('shift')
  const shifted = modifiers.has('shift') ? shiftedCharacters[name] : undefined
  if (shifted) modifiers.delete('shift')
  return normalizeBinding([...modifiers, shifted ?? name].join('+')) ?? name.toLowerCase()
}

/** The modifiers a plugin may write, in any letter case (CodeMirror takes them all). */
const modifierSpellings: readonly (readonly [RegExp, string])[] = [
  [/^(cmd|meta|m)$/i, 'Meta'],
  [/^a(lt)?$/i, 'Alt'],
  [/^(c|ctrl|control)$/i, 'Ctrl'],
  [/^s(hift)?$/i, 'Shift'],
  [/^mod$/i, 'Mod'],
]

function pluginChord(chord: string, platform: KeyPlatform): string | null {
  const parts = chord.split(/-(?!$)/)
  const modifiers = parts
    .slice(0, -1)
    .map((part) => modifierSpellings.find(([spelling]) => spelling.test(part))?.[1])
  if (modifiers.includes(undefined)) return null
  // The Windows/Super key is no modifier of the app's shortcuts: told apart from Ctrl.
  const superKey = platform !== 'mac' && modifiers.includes('Meta')
  const known = modifiers.filter((modifier) => !superKey || modifier !== 'Meta')
  const binding = bindingFromCodeMirror([...known, parts.at(-1)].join('-'), platform)
  return superKey ? `meta+${binding}` : binding
}

/**
 * A key of a plugin's keymap as the app writes it, sequences included
 * (`Ctrl-Alt-h x` → `mod+alt+h x`), or `null` when CodeMirror cannot read
 * it. Two keys CodeMirror holds for the same are written the same.
 */
export function pluginBinding(key: string, platform: KeyPlatform): string | null {
  const chords = key.split(/ (?!$)/).map((chord) => pluginChord(chord, platform))
  return chords.includes(null) ? null : chords.join(' ')
}
