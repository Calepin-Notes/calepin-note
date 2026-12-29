import { onBeforeUnmount, onMounted } from 'vue'
import { msUntilNextDay } from '@/helpers/activity_stats'

/**
 * Calls `onNewDay` at each local midnight while the component is mounted,
 * and every time the page comes back to the screen: the timers of a hidden
 * tab or of a sleeping device run late.
 */
export function useLocalMidnight(onNewDay: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined

  function schedule(): void {
    clearTimeout(timer)
    timer = setTimeout(turn, msUntilNextDay(new Date()))
  }

  function turn(): void {
    onNewDay()
    schedule()
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') turn()
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange)
    schedule()
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange)
    clearTimeout(timer)
  })
}
