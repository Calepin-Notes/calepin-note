/** Strong `ETag` value for content known by its hexadecimal SHA-256. */
export function etagOf(sha256: string): string {
  return `"${sha256.toLowerCase()}"`
}

/**
 * Whether an `If-None-Match` header matches `etag`: `*`, or one of the
 * comma-separated entity tags (weak ones compare equal, RFC 9110 §13.1.2).
 */
export function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false
  return header
    .split(',')
    .map((candidate) => candidate.trim().replace(/^W\//, ''))
    .some((candidate) => candidate === '*' || candidate === etag)
}
