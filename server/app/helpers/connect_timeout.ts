/**
 * Time a connection to one address may take to be established: an equal
 * share of what is left of the deadline between the addresses still to try,
 * this one included. An address that never answers thus leaves time for the
 * next ones, and the last one gets all that is left.
 */
export function connectTimeoutShare(remainingMs: number, addressesLeft: number): number {
  return Math.max(1, Math.floor(remainingMs / Math.max(1, addressesLeft)))
}

/**
 * Failure of a connection that was not established in time. Carries the
 * code the system gives when it gives up by itself, hence a connect error
 * for `isConnectError`: nothing was sent, the next address may be tried.
 */
export class ConnectTimeoutError extends Error {
  readonly code = 'ETIMEDOUT'

  constructor(timeoutMs: number) {
    super(`No connection established after ${timeoutMs} ms`)
    this.name = 'ConnectTimeoutError'
  }
}
