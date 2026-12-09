/**
 * Runs `callback` once the browser is idle (or after `timeout` ms at the
 * latest); where `requestIdleCallback` is missing (Safari), on the next
 * task. Returns a function that cancels it.
 */
export function whenIdle(callback: () => void, timeout = 500): () => void {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(() => callback(), { timeout })
    return () => cancelIdleCallback(handle)
  }
  const handle = setTimeout(callback, 0)
  return () => clearTimeout(handle)
}

/** Resolves on the next animation frame (a scroll renders its rows then). */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}
