import { computed, watch, type ComponentPublicInstance, type Ref } from 'vue'
import { observeElementRect, useVirtualizer, type Rect, type Virtualizer } from '@tanstack/vue-virtual'
import { nextFrame } from '@/helpers/idle'
import { nextFocusIndex } from '@/helpers/roving_focus'
import { listPadding, rowIndexOf, viewportRect } from '@/helpers/virtual_list'

/**
 * Virtualized note list (SPEC §12: a fluid list with 5,000 notes): only
 * the rows in view (plus a few) are rendered, measured as they show. The
 * open note is scrolled into view whenever it changes (keyboard, palette,
 * history, a link), and the arrow keys, Home and End move the focus from
 * row to row, rendering the target row first.
 */
export interface VirtualNoteListOptions {
  /** The scrolling element around the list. */
  scroller: Ref<HTMLElement | null>
  /** Ids of the listed notes, in order. */
  ids: Ref<readonly string[]>
  /** The open note, kept in view. */
  activeId: Ref<string | null>
  /** Height of a row before it is measured. */
  estimate?: Ref<number>
}

/** Height of a row before it is measured (title, excerpt, date line). */
export const noteRowEstimate = 96
/** The same on a phone, whose rows put the date and the excerpt on one line. */
export const phoneNoteRowEstimate = 60
/** Space between rows, in pixels (the list's `gap-1`). */
export const noteRowGap = 4
/** Rows rendered beyond the visible ones, on each side. */
export const noteRowOverscan = 6
/** Size of the scroller before it is measured, or while it has no layout (`viewportRect`). */
const initialRect = { width: 320, height: 960 }
/** Selector of the control that opens a row's note. */
const openSelector = '[data-note-open]'

export function useVirtualNoteList({ scroller, ids, activeId, estimate }: VirtualNoteListOptions) {
  const virtualizer = useVirtualizer<HTMLElement, Element>(
    computed(() => ({
      count: ids.value.length,
      getScrollElement: () => scroller.value,
      estimateSize: () => estimate?.value ?? noteRowEstimate,
      getItemKey: (index: number) => ids.value[index] ?? index,
      overscan: noteRowOverscan,
      gap: noteRowGap,
      initialRect,
      observeElementRect: (instance: Virtualizer<HTMLElement, Element>, onRect: (rect: Rect) => void) =>
        observeElementRect(instance, (rect) => onRect(viewportRect(rect, initialRect))),
    }))
  )
  const rows = computed(() => virtualizer.value.getVirtualItems())
  const padding = computed(() => listPadding(rows.value, virtualizer.value.getTotalSize()))

  /** Measures a rendered row (its `li`), for rows taller than the estimate. */
  function measure(row: Element | ComponentPublicInstance | null): void {
    const element = row instanceof Element ? row : ((row?.$el as Element | undefined) ?? null)
    if (element) virtualizer.value.measureElement(element)
  }

  /** The open note to bring into view once it is listed (a new note shows a moment later). */
  let pendingId: string | null = null
  function reveal(): void {
    const index = rowIndexOf(ids.value, pendingId)
    if (index === null) return
    pendingId = null
    virtualizer.value.scrollToIndex(index, { align: 'auto' })
  }
  watch(
    activeId,
    (id) => {
      pendingId = id
      reveal()
    },
    { immediate: true, flush: 'post' }
  )
  watch(ids, () => reveal(), { flush: 'post' })

  /** Focuses the open control of a row, scrolling it into the rendered range first. */
  async function focusRow(index: number): Promise<void> {
    virtualizer.value.scrollToIndex(index, { align: 'auto' })
    for (let frame = 0; frame < 5; frame += 1) {
      const target = scroller.value?.querySelector<HTMLElement>(`[data-index="${index}"] ${openSelector}`)
      if (target) return target.focus()
      await nextFrame()
    }
  }

  /** Arrow keys, Home and End on a row move to another row; the arrows stop at the ends, as in the notebook tree. */
  function onKeydown(event: KeyboardEvent): void {
    const target = event.target instanceof HTMLElement ? event.target : null
    const row = target?.closest<HTMLElement>('[data-index]')
    if (!row) return
    const next = nextFocusIndex(Number(row.dataset.index), ids.value.length, event.key, 'vertical', 'stop')
    if (next === null) return
    event.preventDefault()
    void focusRow(next)
  }

  return { rows, padding, measure, onKeydown, focusRow }
}
