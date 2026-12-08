import { DateTime } from 'luxon'

/**
 * Full ISO 8601 date-time with an explicit zone (`Z` or `±hh:mm`), as sent
 * by clients for `created_at`, `updated_at` and `trashed_at`.
 */
export const isoDateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/

/**
 * Parses a client date-time; null when it is not a valid, zoned ISO 8601
 * date-time.
 */
export function parseIsoDateTime(value: string): DateTime | null {
  if (!isoDateTimePattern.test(value)) {
    return null
  }
  const parsed = DateTime.fromISO(value, { zone: 'utc' })
  return parsed.isValid ? parsed : null
}

/**
 * Wire format of a date-time: UTC with milliseconds.
 */
export function toIsoDateTime(value: DateTime): string {
  return value.toUTC().toISO()!
}

export function toIsoDateTimeOrNull(value: DateTime | null | undefined): string | null {
  return value ? toIsoDateTime(value) : null
}
