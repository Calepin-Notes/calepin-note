import { ref, watch, type Ref } from 'vue'
import { keptActiveIndex, nextFocusIndex } from '@/helpers/roving_focus'

export interface ActiveOptionConfig<T> {
  /** Stable key of an option: the highlight follows it when the list recomputes. */
  keyOf?: (option: T) => string
  /** Changes of this source (the typed query) bring the highlight back to the first option. */
  resetOn?: Ref<unknown>
}

/**
 * Highlighted option of a combobox's list (WAI-ARIA combobox pattern): the
 * focus stays in the text field, arrows move the highlight and wrap
 * around. A new query goes back to the first option; a list updated
 * otherwise (a sync changing the open note) keeps the highlighted one when
 * it is still there (with `keyOf`).
 */
export function useActiveOption<T>(options: Ref<readonly T[]>, config: ActiveOptionConfig<T> = {}) {
  const active = ref(0)

  watch([options, () => config.resetOn?.value], ([next, reset], [previous, previousReset]) => {
    const { keyOf } = config
    const previousOption = previous?.[active.value]
    const keep = keyOf && reset === previousReset && previousOption !== undefined
    active.value = keep ? keptActiveIndex(keyOf(previousOption), next.map(keyOf)) : 0
  })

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
