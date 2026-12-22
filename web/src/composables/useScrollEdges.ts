import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef, type Ref } from 'vue'
import { scrollEdges, type ScrollEdges } from '@/helpers/scroll_edges'

/**
 * Tells that a sideways scroller holds more (issue #60): the classes that
 * fade its edges where something is hidden, live. Only the look changes:
 * every control stays reachable.
 */
export function useScrollEdges(scroller: Ref<HTMLElement | null>): {
  edges: Ref<ScrollEdges>
  fade: ComputedRef<Record<string, boolean>>
} {
  const edges = ref<ScrollEdges>({ start: false, end: false })
  let observer: ResizeObserver | null = null

  function measure(): void {
    if (scroller.value) edges.value = scrollEdges(scroller.value)
  }

  onMounted(() => {
    const element = scroller.value
    if (!element) return
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    observer = new ResizeObserver(measure)
    observer.observe(element)
  })
  onBeforeUnmount(() => {
    scroller.value?.removeEventListener('scroll', measure)
    observer?.disconnect()
  })

  const fade = computed(() => ({
    'mask-l-from-90%': edges.value.start,
    'mask-r-from-90%': edges.value.end,
  }))
  return { edges, fade }
}
