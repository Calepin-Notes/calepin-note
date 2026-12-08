/**
 * Canonical form of an e-mail address, used for storage and lookups.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}
