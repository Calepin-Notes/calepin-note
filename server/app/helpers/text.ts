/**
 * Whether a string holds a NUL character (U+0000). PostgreSQL text columns
 * cannot store it: such a value must be refused before reaching the
 * database.
 */
export function hasNulCharacter(value: string): boolean {
  return value.includes('\u0000')
}
