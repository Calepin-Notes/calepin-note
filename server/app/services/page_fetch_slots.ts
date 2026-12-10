/**
 * Caps the outbound page fetches running at once in this process, whatever
 * the number of accounts asking: beyond the cap a fetch is refused at once
 * instead of queued, so that the route can pile up neither sockets nor
 * pending requests.
 *
 * Holds a counter, hence bound as a **singleton** in
 * `#providers/page_fetch_provider`: never build it in application code.
 */
export default class PageFetchSlots {
  #taken = 0

  constructor(readonly capacity: number = 4) {}

  /** Fetches holding a slot right now. */
  get taken(): number {
    return this.#taken
  }

  /**
   * Takes a slot when one is free. Answers `false` without waiting when
   * all are taken; on `true` the caller must call `release()` exactly once.
   */
  tryAcquire(): boolean {
    if (this.#taken >= this.capacity) {
      return false
    }
    this.#taken += 1
    return true
  }

  /** Gives back a slot taken by `tryAcquire()`. */
  release(): void {
    this.#taken = Math.max(0, this.#taken - 1)
  }
}
