import { verticalScrollEdges, type VerticalScrollBox } from './scroll_edges'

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
  target: EventTarget | null
}

/** Keys that also press the focused button or follow the focused link. */
const activationKeys = new Set(['Enter', ' '])

const controlSelector =
  'button, a[href], input, select, textarea, summary, [role="button"], [contenteditable]'

/** Whether a key goes to the focused control rather than to the slides. */
function isControlKey(event: PresentationKey): boolean {
  return (
    activationKeys.has(event.key) &&
    event.target instanceof Element &&
    event.target.closest(controlSelector) !== null
  )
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
 * Ctrl, Cmd or Alt are left to the app (shortcuts, system), and Enter or
 * Space on a focused control (Leave, Previous…) to that control.
 */
export function presentationAction(event: PresentationKey): PresentationAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey || isControlKey(event)) return null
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

/** Part of the visible height a key scrolls: a page keeps a few lines of the one before. */
const pageScroll = 0.85
const lineScroll = 0.15

/** Keys that go through a slide taller than the screen before changing slide. */
const scrollKeys: Record<string, number> = {
  ArrowDown: lineScroll,
  PageDown: pageScroll,
  ' ': pageScroll,
  ArrowUp: -lineScroll,
  PageUp: -pageScroll,
}

interface ScrollKey {
  key: string
  /** The key is held down. */
  repeat: boolean
}

/**
 * How far a key scrolls the slide, in pixels, or `null` when it changes
 * slide: the key always does (Left, Right, Enter…), the slide fits, or its
 * edge is reached. A key held down stops at that edge (0): reading on to the
 * end of a slide does not run through the next ones.
 */
export function slideScrollStep({ key, repeat }: ScrollKey, box: VerticalScrollBox): number | null {
  const step = (scrollKeys[key] ?? 0) * box.clientHeight
  const { start, end } = verticalScrollEdges(box)
  if (step === 0 || (!start && !end)) return null
  if (step > 0 ? end : start) return Math.round(step)
  return repeat ? 0 : null
}

/** How far the button under a slide that continues scrolls it. */
export function slidePageStep(box: VerticalScrollBox): number {
  return Math.round(pageScroll * box.clientHeight)
}
