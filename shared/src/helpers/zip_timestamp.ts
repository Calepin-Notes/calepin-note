/**
 * Modification times of ZIP entries, for the client's « Exporter tout » and
 * the server's full account export. The ZIP (DOS) date format only holds
 * local times from 1980 to 2099 (fflate throws on anything else, other
 * writers store garbage); a note's `updated_at` comes from the device clock
 * (1970 after a battery reset, or far in the future), so every time is
 * clamped into that range.
 */

/** Earliest time a ZIP entry can carry (local time). */
export const ZIP_MIN_DATE = new Date(1980, 0, 1, 0, 0, 0);

/** Latest one (the DOS format counts seconds by twos). */
export const ZIP_MAX_DATE = new Date(2099, 11, 31, 23, 59, 58);

function clamp(date: Date): Date {
  if (date < ZIP_MIN_DATE) return new Date(ZIP_MIN_DATE);
  if (date > ZIP_MAX_DATE) return new Date(ZIP_MAX_DATE);
  return date;
}

/**
 * Time of an entry from an ISO string: clamped into the ZIP range; `now`
 * (clamped too) when the string is absent or not a date.
 */
export function zipTimestamp(
  iso: string | undefined,
  now: Date = new Date(),
): Date {
  const date = iso === undefined ? new Date(Number.NaN) : new Date(iso);
  return clamp(Number.isNaN(date.getTime()) ? new Date(now) : date);
}
