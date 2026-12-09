import { computed, type ComputedRef } from 'vue'
import { coarsePointerQuery, screenClass, screenQueries, type ScreenClass } from '@/helpers/layout'
import { matchesNow, useMediaQuery } from './useMediaQuery'

/**
 * Class of the screen (phone, tablet, desktop) and its main pointer, live
 * (a window resized, a tablet turned).
 */
export function useScreen(): {
  screen: ComputedRef<ScreenClass>
  isPhone: ComputedRef<boolean>
  coarsePointer: ComputedRef<boolean>
} {
  const tablet = useMediaQuery(screenQueries.tablet)
  const desktop = useMediaQuery(screenQueries.desktop)
  const coarse = useMediaQuery(coarsePointerQuery)
  const screen = computed(() => screenClass({ tablet: tablet.value, desktop: desktop.value }))
  return {
    screen,
    isPhone: computed(() => screen.value === 'phone'),
    coarsePointer: computed(() => coarse.value),
  }
}

/** Class of the screen right now (first-visit defaults). */
export function currentScreen(): ScreenClass {
  return screenClass({ tablet: matchesNow(screenQueries.tablet), desktop: matchesNow(screenQueries.desktop) })
}
