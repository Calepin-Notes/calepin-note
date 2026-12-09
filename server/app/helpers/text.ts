/**
 * Whether a string holds a NUL character (U+0000). PostgreSQL text columns
 * cannot store it: such a value must be refused before reaching the
 * database.
 */
export function hasNulCharacter(value: string): boolean {
  return value.includes('\u0000')
}

/**
 * Escapes the LIKE wildcards (`%`, `_`) and the escape character itself,
 * so that a user's text matches literally (default `\` escape).
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}
