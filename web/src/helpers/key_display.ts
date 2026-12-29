import type { Modifier } from './key_bindings'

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
