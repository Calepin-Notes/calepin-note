/**
 * Dates of an imported note (SPEC §8.8): those written in the file when it
 * has some, else the file's own modification time, else now.
 */
export interface ImportDatesInput {
  /** Creation date from the front matter or the HTML head, as written. */
  created?: string
  /** Modification date from the front matter or the HTML head, as written. */
  updated?: string
  /** `File.lastModified`, in milliseconds. */
  fileModified?: number
  now: string
}

export interface ImportDates {
  created_at: string
  updated_at: string
}

/** Start of year 0001, the earliest timestamp the server accepts. */
function yearOneUtc(): number {
  const date = new Date(0)
  date.setUTCFullYear(1, 0, 1)
  date.setUTCHours(0, 0, 0, 0)
  return date.getTime()
}

const isoDate =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d{0,6})?)?[ ]?(Z|[+-]\d{2}:?\d{2})?)?$/i

/** Minutes east of UTC of a written zone (`Z`, `+02:00`, `-0530`); none is UTC. */
function zoneMinutes(zone: string | undefined): number {
  if (zone === undefined || /^z$/i.test(zone)) return 0
  const digits = zone.slice(1).replace(':', '')
  const minutes = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2))
  return zone.startsWith('-') ? -minutes : minutes
}

/**
 * Milliseconds of a date written as ISO 8601 (`2024-03-05`, with an optional
 * time and zone), read as UTC when it names no zone; `null` for anything
 * else. `Date.parse` is not used: it guesses differently in each browser
 * (`5` is May 2001 in Chrome).
 */
export function parseImportDate(written: string): number | null {
  const match = isoDate.exec(written.trim())
  if (!match) return null
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map((part) => Number(part ?? 0))
  const date = new Date(0)
  date.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day)
  date.setUTCHours(hour ?? 0, minute, second, Number((match[7] ?? '0').padEnd(3, '0')))
  const sameDay = date.getUTCMonth() === (month ?? 1) - 1 && date.getUTCDate() === day
  const sameTime = date.getUTCHours() === hour && date.getUTCMinutes() === minute && date.getUTCSeconds() === second
  return sameDay && sameTime ? date.getTime() - zoneMinutes(match[8]) * 60_000 : null
}

/** Milliseconds of a written or numeric date, when valid and usable. */
function validTime(value: string | number | undefined, latest: number): number | null {
  if (value === undefined) return null
  const time = typeof value === 'number' ? value : parseImportDate(value)
  if (time === null || !Number.isFinite(time) || time < yearOneUtc() || time > latest) return null
  return time
}

/**
 * `created_at` and `updated_at` of an imported note. Dates that cannot be
 * read, or in the future (a wrong device clock), are left out; a note is
 * never modified before it was created.
 */
export function importDates(input: ImportDatesInput): ImportDates {
  const now = Date.parse(input.now)
  const fallback = validTime(input.fileModified, now)
  const created = validTime(input.created, now)
  const updated = validTime(input.updated, now)
  const updatedAt = updated ?? fallback ?? created ?? now
  const createdAt = Math.min(created ?? updated ?? fallback ?? now, updatedAt)
  return { created_at: new Date(createdAt).toISOString(), updated_at: new Date(updatedAt).toISOString() }
}
