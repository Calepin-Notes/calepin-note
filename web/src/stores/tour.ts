import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { currentScreen } from '@/composables/useScreen'
import { moveTourStep, tourSteps, type TourLayout } from '@/helpers/tour'
import { useEditorStore } from './editor'
import { useLayoutStore } from './layout'
import { useLibraryStore } from './library'

/**
 * The short tour of the app (SPEC §8.9): which step is shown. It starts at
 * the end of the first-launch assistant and from the help; the steps depend
 * on the layout it started in (a phone shows one column at a time).
 */
export const useTourStore = defineStore('tour', () => {
  const library = useLibraryStore()
  const layout = useLayoutStore()
  const editor = useEditorStore()
  const active = ref(false)
  const layoutKind = ref<TourLayout>('wide')
  const index = ref(0)

  const steps = computed(() => tourSteps(layoutKind.value))
  const step = computed(() => (active.value ? (steps.value[index.value] ?? null) : null))
  const isFirst = computed(() => index.value === 0)
  const isLast = computed(() => index.value >= steps.value.length - 1)

  /** Starts at the first step, for the screen of the moment unless told otherwise. */
  function start(startLayout: TourLayout = currentScreen() === 'phone' ? 'phone' : 'wide'): void {
    layoutKind.value = startLayout
    index.value = 0
    active.value = true
  }

  /**
   * The controls of the tour live in the sidebar and the list: leaves focus
   * mode and unfolds both, the one of the current step last (a narrow window
   * of the desktop app shows one at a time).
   */
  function revealColumns(): void {
    editor.focusMode = false
    const last = step.value?.pane === 'sidebar' ? 'sidebar' : 'list'
    layout.show(last === 'sidebar' ? 'list' : 'sidebar')
    layout.show(last)
  }

  /** Next step; on the last one, the tour is over. */
  function next(): void {
    if (isLast.value) return stop()
    index.value = moveTourStep(index.value, 1, steps.value.length)
  }

  function back(): void {
    index.value = moveTourStep(index.value, -1, steps.value.length)
  }

  /** Ends the tour: done, skipped or dismissed with Escape. */
  function stop(): void {
    active.value = false
    index.value = 0
  }

  // Sign-out or another account: the tour never stays open for it.
  watch(() => library.userId, stop)

  return { active, layout: layoutKind, index, steps, step, isFirst, isLast, start, revealColumns, next, back, stop }
})
