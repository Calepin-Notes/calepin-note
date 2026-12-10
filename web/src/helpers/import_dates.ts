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

/** Milliseconds of a written or numeric date, when valid and usable. */
function validTime(value: string | number | undefined, latest: number): number | null {
  if (value === undefined || value === '') return null
  const time = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(time) || time < yearOneUtc() || time > latest) return null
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
