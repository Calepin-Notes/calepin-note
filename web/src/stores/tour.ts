import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { currentScreen } from '@/composables/useScreen'
import { moveTourStep, tourSteps, type TourLayout } from '@/helpers/tour'
import { useLibraryStore } from './library'

/**
 * The short tour of the app (SPEC §8.9): which step is shown. It starts at
 * the end of the first-launch assistant and from the help; the steps depend
 * on the layout it started in (a phone shows one column at a time).
 */
export const useTourStore = defineStore('tour', () => {
  const library = useLibraryStore()
  const active = ref(false)
  const layout = ref<TourLayout>('wide')
  const index = ref(0)

  const steps = computed(() => tourSteps(layout.value))
  const step = computed(() => (active.value ? (steps.value[index.value] ?? null) : null))
  const isFirst = computed(() => index.value === 0)
  const isLast = computed(() => index.value >= steps.value.length - 1)

  /** Starts at the first step, for the screen of the moment unless told otherwise. */
  function start(startLayout: TourLayout = currentScreen() === 'phone' ? 'phone' : 'wide'): void {
    layout.value = startLayout
    index.value = 0
    active.value = true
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

  return { active, layout, index, steps, step, isFirst, isLast, start, next, back, stop }
})
