import type { Ref } from 'vue'
import { nextFocusIndex, type FocusAxis, type FocusEnds } from '@/helpers/roving_focus'

/**
 * Arrow keys, Home and End move the focus between the controls of a
 * toolbar, a menu or a list (which stops at its ends: `stop`). Returns the
 * keydown handler to put on the container.
 */
export function useRovingFocus(
  container: Ref<HTMLElement | null>,
  selector: string,
  axis: FocusAxis,
  ends: FocusEnds = 'wrap'
) {
  return function onKeydown(event: KeyboardEvent): void {
    const items = [...(container.value?.querySelectorAll<HTMLElement>(selector) ?? [])]
    const current = items.findIndex((item) => item === document.activeElement)
    const next = nextFocusIndex(current, items.length, event.key, axis, ends)
    if (next === null) return
    event.preventDefault()
    items[next]?.focus()
  }
}
