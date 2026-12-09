/**
 * Whether an error is a PostgreSQL data exception (SQLSTATE class 22:
 * invalid text, date out of range…) or integrity constraint violation
 * (class 23: unique, check, foreign key…). Such errors come from the
 * values written, not from the server: retrying the same write fails
 * again. Other classes (serialization, connection, cancel) are transient
 * or server faults.
 */
export function isPostgresDataError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false
  }
  const { code } = error
  return typeof code === 'string' && /^2[23][0-9A-Z]{3}$/.test(code)
}

/** Whether an error is a PostgreSQL unique violation (SQLSTATE 23505). */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}
