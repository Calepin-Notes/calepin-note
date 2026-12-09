/** Direction a list of controls is laid out in. */
export type FocusAxis = 'horizontal' | 'vertical'

const steps: Record<FocusAxis, Record<string, 1 | -1>> = {
  horizontal: { ArrowRight: 1, ArrowLeft: -1 },
  vertical: { ArrowDown: 1, ArrowUp: -1 },
}

/**
 * Index of the control to focus after a key in a toolbar or a menu (WAI-ARIA
 * patterns): arrows along the axis move and wrap around, Home and End jump
 * to the ends. `null` when the key does not move the focus.
 */
export function nextFocusIndex(current: number, count: number, key: string, axis: FocusAxis): number | null {
  if (count === 0) return null
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = steps[axis][key]
  if (!step) return null
  if (current < 0) return step === 1 ? 0 : count - 1
  return (current + step + count) % count
}

/**
 * Index of the highlighted option once its list changed: the same option
 * (by key) when it is still there, the first one otherwise.
 */
export function keptActiveIndex(previousKey: string | undefined, keys: readonly string[]): number {
  const index = previousKey === undefined ? -1 : keys.indexOf(previousKey)
  return Math.max(index, 0)
}
