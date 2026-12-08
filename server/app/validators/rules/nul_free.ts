import vine from '@vinejs/vine'
import { hasNulCharacter } from '#helpers/text'

/**
 * Refuses a string holding a NUL character, which PostgreSQL cannot store.
 */
const nulFreeRule = vine.createRule((value, _, field) => {
  if (typeof value === 'string' && hasNulCharacter(value)) {
    field.report('The {{ field }} field must not contain a NUL character', 'nulFree', field)
  }
})

/**
 * String schema of a synced field: any string the database can store.
 */
export function nulFreeString() {
  return vine.string().use(nulFreeRule())
}
