/**
 * Whether the `X-Expected-User` header names the session's user. UUIDs are
 * compared case-insensitively; a missing or empty header never matches.
 */
export function matchesExpectedUser(header: string | undefined, userId: string): boolean {
  const expected = header?.trim().toLowerCase()
  return Boolean(expected) && expected === userId.toLowerCase()
}
