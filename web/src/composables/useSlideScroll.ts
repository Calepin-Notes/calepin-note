import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { slidePageStep, slideScrollStep } from '@/helpers/presentation'
import { verticalScrollEdges, type ScrollEdges } from '@/helpers/scroll_edges'

/**
 * A slide taller than the window (issue #335): on which sides `scroller`
 * hides some of it, live, with the classes that fade those edges, and the
 * keys that go through it before changing slide. `content` is what grows
 * inside it (images and diagrams come after the text).
 */
export function useSlideScroll(scroller: Ref<HTMLElement | null>, content: Ref<HTMLElement | null>) {
  const edges = ref<ScrollEdges>({ start: false, end: false })
  let stop = (): void => undefined

  function measure(): void {
    if (scroller.value) edges.value = verticalScrollEdges(scroller.value)
  }

  function observe(element: HTMLElement, inner: HTMLElement): void {
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(inner)
    stop = () => {
      element.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }

  // The slide shows once the note is read, and goes away with it.
  watch(
    [scroller, content],
    ([element, inner]) => {
      stop()
      stop = () => undefined
      if (element && inner) observe(element, inner)
    },
    { flush: 'post', immediate: true }
  )
  onBeforeUnmount(() => stop())

  /** Scrolls with a key; false leaves it to change slide. */
  function onKey(event: KeyboardEvent): boolean {
    const step = scroller.value ? slideScrollStep(event, scroller.value) : null
    if (step === null) return false
    scroller.value?.scrollBy({ top: step })
    return true
  }

  function pageDown(): void {
    if (scroller.value) scroller.value.scrollBy({ top: slidePageStep(scroller.value) })
  }

  /** A slide opens at its top, however far the one before was scrolled. */
  function toTop(): void {
    if (scroller.value) scroller.value.scrollTop = 0
    measure()
  }

  const scrollable = computed(() => edges.value.start || edges.value.end)
  const fade = computed(() => ({
    'mask-t-from-90%': edges.value.start,
    'mask-b-from-85%': edges.value.end,
  }))
  return { edges, fade, scrollable, onKey, pageDown, toTop }
}
