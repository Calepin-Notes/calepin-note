export interface Shortcut {
  key: string
  /** Ctrl on Windows/Linux, Cmd on macOS. */
  mod?: boolean
  shift?: boolean
}

interface KeyLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/**
 * True when the event is exactly the shortcut (Ctrl or Cmd both count as
 * "mod", so the same binding works on every platform).
 */
export function matchesShortcut(event: KeyLike, shortcut: Shortcut): boolean {
  const mod = event.ctrlKey || event.metaKey
  return (
    event.key.toLowerCase() === shortcut.key.toLowerCase() &&
    mod === Boolean(shortcut.mod) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    !event.altKey
  )
}

/**
 * Whether the keyboard focus is in a place where typing must not trigger
 * list shortcuts.
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}
