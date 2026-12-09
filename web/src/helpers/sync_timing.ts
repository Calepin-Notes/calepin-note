/** Delays of the sync triggers (SPEC §6, docs/sync-protocol.md "Cycle"). */
export const syncTimings = {
  /** A cycle runs this long after the last local write. */
  afterWriteMs: 2_000,
  /**
   * A cycle runs this long after the server signals a change (SSE): close
   * signals (an agent writing several notes) share one cycle.
   */
  afterServerSignalMs: 300,
  /** Periodic cycle while the app is open. */
  intervalMs: 30_000,
  /** First retry delay after a network or server error. */
  backoffBaseMs: 2_000,
  /** Longest retry delay. */
  backoffMaxMs: 300_000,
} as const

/**
 * Retry delay after `failures` consecutive failed cycles: 2 s, 4 s, 8 s…
 * up to 5 min.
 */
export function backoffDelay(failures: number): number {
  const exponent = Math.max(0, failures - 1)
  return Math.min(syncTimings.backoffBaseMs * 2 ** exponent, syncTimings.backoffMaxMs)
}

/**
 * Delay before the next run when a trigger asks for one in `requestedMs`
 * while another run is already due in `scheduledMs` (null: none): the
 * sooner wins.
 */
export function soonerDelay(requestedMs: number, scheduledMs: number | null): number {
  return scheduledMs === null ? requestedMs : Math.min(requestedMs, scheduledMs)
}

/**
 * Delay before the next cycle after one that ended with `outcome`: at once
 * when a trigger fired meanwhile; soon when another tab held the lock
 * (`busy`: a write made here must not wait for the periodic cycle);
 * otherwise the periodic delay.
 */
export function delayAfterCycle(outcome: 'synced' | 'busy', rerun: boolean): number {
  if (rerun) return 0
  return outcome === 'busy' ? syncTimings.afterWriteMs : syncTimings.intervalMs
}
