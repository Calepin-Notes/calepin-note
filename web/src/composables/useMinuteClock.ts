import { onScopeDispose, readonly, ref, type Ref } from 'vue'

const tickMs = 60_000
const now = ref(Date.now())
let users = 0
let ticker: ReturnType<typeof setInterval> | null = null

/**
 * Current time (epoch milliseconds), refreshed every minute. One timer is
 * shared by every user, so each row of a long list can read it; the timer
 * stops with the last user.
 */
export function useMinuteClock(): Readonly<Ref<number>> {
  if (users === 0) {
    now.value = Date.now()
    ticker = setInterval(() => (now.value = Date.now()), tickMs)
  }
  users += 1
  onScopeDispose(() => {
    users -= 1
    if (users === 0 && ticker !== null) {
      clearInterval(ticker)
      ticker = null
    }
  })
  return readonly(now)
}
