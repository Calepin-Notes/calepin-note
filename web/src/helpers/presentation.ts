/**
 * Presentation mode of a note (SPEC §8.10, desktop app): the note shown as
 * slides, one at a time, full screen, driven from the keyboard.
 */

/** Path of the presentation route, under the signed-in layout. */
export const PRESENTATION_PATH = '/present'

/** Name of the presentation route. */
export const PRESENTATION_ROUTE = 'present'

/** What a key does during a presentation. */
export type PresentationAction = 'next' | 'previous' | 'first' | 'last' | 'exit'

interface PresentationKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

const keyActions: Record<string, PresentationAction> = {
  ArrowRight: 'next',
  ArrowDown: 'next',
  PageDown: 'next',
  ' ': 'next',
  Enter: 'next',
  ArrowLeft: 'previous',
  ArrowUp: 'previous',
  PageUp: 'previous',
  Backspace: 'previous',
  Home: 'first',
  End: 'last',
  Escape: 'exit',
}

/**
 * The action of a key press, `null` for any other key. Keys held with
 * Ctrl, Cmd or Alt are left to the app (shortcuts, system).
 */
export function presentationAction(event: PresentationKey): PresentationAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  return keyActions[event.key] ?? null
}

/** The slide an action leads to, within `0 … count - 1`. */
export function slideAfter(
  action: Exclude<PresentationAction, 'exit'>,
  current: number,
  count: number
): number {
  const last = Math.max(count - 1, 0)
  const targets: Record<typeof action, number> = {
    next: current + 1,
    previous: current - 1,
    first: 0,
    last,
  }
  return clampSlide(targets[action], count)
}

/** A slide index kept within the slides (0 when there are none). */
export function clampSlide(index: number, count: number): number {
  return Math.min(Math.max(index, 0), Math.max(count - 1, 0))
}
