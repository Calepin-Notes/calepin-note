import { DateTime } from 'luxon'

/**
 * Full ISO 8601 date-time with an explicit zone (`Z` or `±hh:mm`), as sent
 * by clients for `created_at`, `updated_at` and `trashed_at`.
 */
export const isoDateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/

/**
 * Years a stored date-time may fall in, once converted to UTC: the
 * four-digit years of ISO 8601 that PostgreSQL and every client format
 * alike (no year 0, no extended years).
 */
export const isoDateTimeYears = { min: 1, max: 9999 } as const

/**
 * Parses a client date-time; null when it is not a valid, zoned ISO 8601
 * date-time, or when it falls outside `isoDateTimeYears` in UTC.
 */
export function parseIsoDateTime(value: string): DateTime | null {
  if (!isoDateTimePattern.test(value)) {
    return null
  }
  const parsed = DateTime.fromISO(value, { zone: 'utc' })
  const inRange = parsed.year >= isoDateTimeYears.min && parsed.year <= isoDateTimeYears.max
  return parsed.isValid && inRange ? parsed : null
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
