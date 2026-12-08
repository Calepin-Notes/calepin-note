import string from '@adonisjs/core/helpers/string'

/**
 * Fields of every synced record, allowed in `data` besides the entity's
 * own. The server ignores `id`, `user_id`, `revision` and `sync_seq`; it
 * reads `created_at`, `updated_at` and, in an upsert, `deleted_at`.
 */
export const syncCommonFields = [
  'id',
  'user_id',
  'revision',
  'sync_seq',
  'created_at',
  'updated_at',
  'deleted_at',
] as const

/** Note fields whose change is recorded in `note_revisions`. */
const noteContentAttributes = ['title', 'body']

/**
 * Keys of a pushed payload that belong neither to the entity nor to the
 * common sync fields.
 */
export function unknownFields(
  data: Record<string, unknown>,
  entityFields: readonly string[]
): string[] {
  const allowed = new Set<string>([...syncCommonFields, ...entityFields])
  return Object.keys(data).filter((key) => !allowed.has(key))
}

/**
 * Keys sent as `null` although the field cannot be null. Validators treat
 * an optional `null` as absent: without this check a `null` title would be
 * silently replaced by the column default instead of being refused.
 * Server-owned common fields are ignored, whatever their value.
 */
export function unexpectedNulls(
  data: Record<string, unknown>,
  input: { fields: readonly string[]; nullable: readonly string[] }
): string[] {
  const checked = [...input.fields, 'created_at', 'updated_at']
  return checked.filter((key) => data[key] === null && !input.nullable.includes(key))
}

/**
 * Required keys absent (or undefined) from a payload. `null` counts as
 * present: nullability is checked by the validator.
 */
export function missingFields(
  data: Record<string, unknown>,
  required: readonly string[]
): string[] {
  return required.filter((key) => data[key] === undefined)
}

/**
 * Copy without the undefined entries: an omitted field keeps its value.
 */
export function definedEntries<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined)
  ) as Partial<T>
}

/**
 * Wire (snake_case) keys to Lucid model attribute (camelCase) keys.
 */
export function toModelAttributes(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [string.camelCase(key), value])
  )
}

/**
 * Whether a note write changes its content: a new note, or a dirty title
 * or body.
 */
export function hasContentChange(input: {
  isNew: boolean
  dirtyAttributes: readonly string[]
}): boolean {
  return input.isNew || input.dirtyAttributes.some((key) => noteContentAttributes.includes(key))
}
