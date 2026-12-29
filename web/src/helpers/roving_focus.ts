/** Direction a list of controls is laid out in. */
export type FocusAxis = 'horizontal' | 'vertical'

/**
 * What the arrows do past the last item: menus, toolbars and comboboxes go
 * back to the first one (`wrap`); lists and trees, whose end is worth
 * feeling, stop there (`stop`), as the WAI-ARIA tree and listbox patterns do.
 */
export type FocusEnds = 'wrap' | 'stop'

const steps: Record<FocusAxis, Record<string, 1 | -1>> = {
  horizontal: { ArrowRight: 1, ArrowLeft: -1 },
  vertical: { ArrowDown: 1, ArrowUp: -1 },
}

/**
 * Index of the control to focus after a key in a composite widget (WAI-ARIA
 * patterns): arrows along the axis move, Home and End jump to the ends,
 * where `ends` decides. `null` when the key does not move the focus.
 */
export function nextFocusIndex(
  current: number,
  count: number,
  key: string,
  axis: FocusAxis,
  ends: FocusEnds = 'wrap'
): number | null {
  if (count === 0) return null
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = steps[axis][key]
  if (!step) return null
  if (current < 0) return step === 1 ? 0 : count - 1
  const next = current + step
  if (ends === 'stop') return next >= 0 && next < count ? next : null
  return (next + count) % count
}

/**
 * The item holding the tab stop of a list or a tree (roving tabindex): the
 * last one focused, else the selected one, else the first one. Items no
 * longer listed are passed over.
 */
export function rovingTabStop(
  ids: readonly string[],
  focusedId: string | null,
  activeId: string | null
): string | null {
  return [focusedId, activeId].find((id) => id !== null && ids.includes(id)) ?? ids[0] ?? null
}

/**
 * Index of the highlighted option once its list changed: the same option
 * (by key) when it is still there, the first one otherwise.
 */
export function keptActiveIndex(previousKey: string | undefined, keys: readonly string[]): number {
  const index = previousKey === undefined ? -1 : keys.indexOf(previousKey)
  return Math.max(index, 0)
}
