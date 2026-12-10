/** `code` of a Node.js system or DNS error, when the value carries one. */
function errorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null
  }
  return typeof error.code === 'string' ? error.code : null
}

const missingRecordCodes: ReadonlySet<string> = new Set(['ENODATA', 'ENOTFOUND'])

/**
 * Whether a DNS query failed because the name has no record of the asked
 * type (or does not exist): an answer, not a failure of the resolution.
 * Timeouts, cancellations and server failures answer `false`.
 */
export function isMissingRecordError(error: unknown): boolean {
  const code = errorCode(error)
  return code !== null && missingRecordCodes.has(code)
}

const connectErrorCodes: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EHOSTDOWN',
  'ENETDOWN',
  'EADDRNOTAVAIL',
  'ETIMEDOUT',
])

/**
 * Whether a request failed before its connection was established (nothing
 * listening, no route to the address…): nothing was sent, so another
 * address of the same host may be tried. An abort, a TLS failure or a
 * connection reset answer `false`.
 */
export function isConnectError(error: unknown): boolean {
  const code = errorCode(error)
  return code !== null && connectErrorCodes.has(code)
}
