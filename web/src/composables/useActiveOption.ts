import { ref, watch, type Ref } from 'vue'
import { nextFocusIndex } from '@/helpers/roving_focus'

/**
 * Highlighted option of a combobox's list (WAI-ARIA combobox pattern): the
 * focus stays in the text field, arrows move the highlight and wrap
 * around, and it goes back to the first option whenever the list changes.
 */
export function useActiveOption(options: Ref<readonly unknown[]>) {
  const active = ref(0)

  watch(options, () => (active.value = 0))

  /** Handles ArrowDown and ArrowUp; returns whether the key was used. */
  function onArrow(event: KeyboardEvent): boolean {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return false
    const next = nextFocusIndex(active.value, options.value.length, event.key, 'vertical')
    event.preventDefault()
    if (next !== null) active.value = next
    return true
  }

  return { active, onArrow }
}
