import { computed, ref, type Ref } from 'vue'
import { nextFocusIndex, rovingTabStop } from '@/helpers/roving_focus'
import { useTypeAhead } from './useTypeAhead'

const itemSelector = '[data-roving-id]'

export interface RovingListOptions {
  /** Ids of the listed items, in order. */
  ids: Ref<readonly string[]>
  /** Names of these items, in the same order: typing the start of one goes to it. */
  names: Ref<readonly string[]>
  /** Item of the current selection: the tab stop until another one is focused. */
  activeId: Ref<string | null>
}

/**
 * Keyboard of a list of buttons as one tab stop (roving tabindex): Up, Down,
 * Home and End move between the items (`[data-roving-id]`) and stop at the
 * ends, typing a name jumps to it. The other controls of a row (its menu) keep their own keys, and are
 * tab stops on the row of `tabbableId` only.
 */
export function useRovingList(root: Ref<HTMLElement | null>, { ids, names, activeId }: RovingListOptions) {
  const focusedId = ref<string | null>(null)
  const tabbableId = computed(() => rovingTabStop(ids.value, focusedId.value, activeId.value))
  const typeAhead = useTypeAhead()

  /** Item an arrow, Home or End leads to. */
  function movedIndex(event: KeyboardEvent, current: number, count: number): number | null {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null
    return nextFocusIndex(current, count, event.key, 'vertical', 'stop')
  }

  function onKeydown(event: KeyboardEvent): void {
    const items = [...(root.value?.querySelectorAll<HTMLElement>(itemSelector) ?? [])]
    const current = items.findIndex((item) => item === event.target)
    if (current < 0) return
    const moved = movedIndex(event, current, items.length)
    const next = moved ?? typeAhead(event, names.value, current)
    if (next === null) return
    event.preventDefault()
    // A letter that leads to an item is spent, as in the tree: the app's
    // shortcuts on plain letters (`g a`, on the window) do not see it.
    if (moved === null) event.stopPropagation()
    items[next]?.focus()
  }

  /** An item focused by a click or a tab keeps the tab stop. */
  function onFocusin(event: FocusEvent): void {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>(itemSelector) : null
    if (item?.dataset.rovingId) focusedId.value = item.dataset.rovingId
  }

  return { tabbableId, onKeydown, onFocusin }
}
