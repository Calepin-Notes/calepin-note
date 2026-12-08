/**
 * Whether two e-mail addresses name the same account (uniqueness is
 * case-insensitive, SPEC §9; surrounding spaces are ignored).
 */
export function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}
