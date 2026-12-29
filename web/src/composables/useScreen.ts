import { computed, type ComputedRef } from 'vue'
import { isDesktop } from '@/api/server_url'
import {
  coarsePointerQuery,
  desktopWindowQueries,
  screenClass,
  screenQueries,
  type ScreenClass,
} from '@/helpers/layout'
import { matchesNow, useMediaQuery } from './useMediaQuery'

/** Where the columns start to sit side by side: earlier in a window of the desktop app. */
const sideBySideQuery = () => (isDesktop() ? desktopWindowQueries.sideBySide : screenQueries.tablet)

/**
 * Class of the screen (phone, tablet, desktop) and its main pointer, live
 * (a window resized, a tablet turned).
 */
export function useScreen(): {
  screen: ComputedRef<ScreenClass>
  isPhone: ComputedRef<boolean>
  coarsePointer: ComputedRef<boolean>
} {
  const tablet = useMediaQuery(sideBySideQuery())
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
  return screenClass({ tablet: matchesNow(sideBySideQuery()), desktop: matchesNow(screenQueries.desktop) })
}

/**
 * Whether a window of the desktop app has room for two columns, not three
 * (600 to 1000px, issue #339). Always `false` on the web.
 */
export function useNarrowWindow(): ComputedRef<boolean> {
  const sideBySide = useMediaQuery(desktopWindowQueries.sideBySide)
  const threeColumns = useMediaQuery(desktopWindowQueries.threeColumns)
  return computed(() => isDesktop() && sideBySide.value && !threeColumns.value)
}
