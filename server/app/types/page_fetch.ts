/**
 * Server-side types of the outbound page fetch (SPEC §8.2, title of a pasted
 * URL). Nothing here reaches the client.
 */

/** An HTML document read from a public host, possibly cut at the size cap. */
export interface FetchedPage {
  /** Raw bytes, at most `PageFetchPolicy.maxBodyBytes`. */
  body: Uint8Array
  /** `Content-Type` header of the response (always an HTML media type). */
  contentType: string
}

/** A URL whose host resolved to addresses the policy all allows. */
export interface VettedTarget {
  url: URL
  /**
   * The only addresses a connection may be opened to, in the order they are
   * tried (IPv4 first).
   */
  addresses: string[]
}

/** Time limit of a whole fetch, DNS and redirections included. */
export interface FetchDeadline {
  /** Aborts when the time is up. */
  signal: AbortSignal
  /** The same instant, on the monotonic clock of `performance.now()`. */
  endsAt: number
}

/** Limits of one connection to one vetted address. */
export interface ConnectionAttempt {
  /** Ends the request, whatever its state, at the deadline of the fetch. */
  signal: AbortSignal
  /** Time left to establish the connection; it no longer counts once connected. */
  connectTimeoutMs: number
}
