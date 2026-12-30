/** Longest stretch of work between two pauses: under one frame, so that scrolling and typing stay smooth. */
export const workBudgetMs = 12

/**
 * Lets the browser draw and answer the user, then goes on. A message rather
 * than a timer: timers of a tab in the background run once a second.
 */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

export interface PacerOptions {
  budgetMs?: number
  now?: () => number
  pause?: () => Promise<void>
}

/**
 * For long work that needs the DOM, hence the main thread: call the pacer
 * between two steps, it pauses once the steps since the last pause have
 * used up the budget.
 */
export function createPacer({
  budgetMs = workBudgetMs,
  now = () => performance.now(),
  pause = yieldToBrowser,
}: PacerOptions = {}): () => Promise<void> {
  let start = now()
  return async () => {
    if (now() - start < budgetMs) return
    await pause()
    start = now()
  }
}
