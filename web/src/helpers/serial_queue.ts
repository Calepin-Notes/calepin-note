/** Runs async tasks one after the other, in the order they were queued. */
export type SerialQueue = <T>(task: () => Promise<T>) => Promise<T>

/**
 * A queue (a mutex) for work that must not interleave, such as a library
 * configured globally before each call: a task starts once the previous
 * one has settled, whether it succeeded or failed.
 */
export function createSerialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task)
    tail = run.catch(() => undefined)
    return run
  }
}
