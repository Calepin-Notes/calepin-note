import { syncTimings } from '@/helpers/sync_timing'

/** Kept within the bounds of the engine's own backoff: no tight loop, no endless wait. */
function boundedWait(ms: number): number {
  return Math.min(Math.max(ms, syncTimings.backoffBaseMs), syncTimings.backoffMaxMs)
}

/** An HTTP date ("Tue, 29 Dec 2026 10:01:30 GMT") as a timestamp, null for anything else. */
function httpDate(value: string): number | null {
  if (!/^[a-z]+,? /i.test(value)) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : time
}

/** The wait a refused request asks for, in ms: only a 429 carries one, any other status answers null. */
export function askedWaitMs(response: Response): number | null {
  return response.status === 429 ? retryAfterMs(response.headers, Date.now()) : null
}

/**
 * How long a refused request must wait, in ms, from its `Retry-After`
 * header: a number of seconds or an HTTP date, bounded. The date is counted
 * from the server's own clock (`Date` header) when the answer gives it: the
 * device's may be wrong. Null when the header is absent or unreadable.
 */
export function retryAfterMs(headers: Headers, now: number): number | null {
  const value = headers.get('Retry-After')?.trim() ?? ''
  if (/^\d+$/.test(value)) return boundedWait(Number(value) * 1_000)
  const until = httpDate(value)
  if (until === null) return null
  return boundedWait(until - (httpDate(headers.get('Date') ?? '') ?? now))
}
