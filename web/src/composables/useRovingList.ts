import { computed, ref, type Ref } from 'vue'
import { nextFocusIndex, rovingTabStop } from '@/helpers/roving_focus'

const itemSelector = '[data-roving-id]'

export interface RovingListOptions {
  /** Ids of the listed items, in order. */
  ids: Ref<readonly string[]>
  /** Item of the current selection: the tab stop until another one is focused. */
  activeId: Ref<string | null>
}

/**
 * Keyboard of a list of buttons as one tab stop (roving tabindex): Up, Down,
 * Home and End move between the items (`[data-roving-id]`) and stop at the
 * ends. The other controls of a row (its menu) keep their own keys, and are
 * tab stops on the row of `tabbableId` only.
 */
export function useRovingList(root: Ref<HTMLElement | null>, { ids, activeId }: RovingListOptions) {
  const focusedId = ref<string | null>(null)
  const tabbableId = computed(() => rovingTabStop(ids.value, focusedId.value, activeId.value))

  function onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const items = [...(root.value?.querySelectorAll<HTMLElement>(itemSelector) ?? [])]
    const current = items.findIndex((item) => item === event.target)
    if (current < 0) return
    const next = nextFocusIndex(current, items.length, event.key, 'vertical', 'stop')
    if (next === null) return
    event.preventDefault()
    items[next]?.focus()
  }

  /** An item focused by a click or a tab keeps the tab stop. */
  function onFocusin(event: FocusEvent): void {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>(itemSelector) : null
    if (item?.dataset.rovingId) focusedId.value = item.dataset.rovingId
  }

  return { tabbableId, onKeydown, onFocusin }
}
