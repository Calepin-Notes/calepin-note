/** Waits before each new try: the first is short, an interrupted file being there at once. */
export const RETRY_DELAYS_MS = [50, 300, 1_000] as const

const wait = (delay: number) => new Promise<void>((resolve) => setTimeout(resolve, delay))

/**
 * Loads a part of the app from its own file (`() => import(…)`), asking
 * again when that fails: a browser may interrupt the files of a page while
 * it reloads, even those the service worker has (issue #455). Rejects with
 * the last error once the tries are spent.
 */
export async function loadWithRetry<T>(load: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await load()
    } catch {
      await wait(delay)
    }
  }
  return load()
}
