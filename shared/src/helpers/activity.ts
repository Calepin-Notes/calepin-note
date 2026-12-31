/**
 * Activity statistics (SPEC §8.4): daily counts over 52 weeks and streaks.
 * Days are calendar days of the device, written `YYYY-MM-DD`.
 */

/** A calendar day, `YYYY-MM-DD`. */
export type DayKey = string

const millisecondsPerDay = 86_400_000

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Calendar day of a date in the time zone of the device. */
export function localDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The day `offset` days after (or before, when negative) a day. */
export function shiftDay(day: DayKey, offset: number): DayKey {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, date) + offset * millisecondsPerDay)
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}

/** Day of the week of a day: 0 is Sunday, 6 is Saturday. */
export function dayOfWeek(day: DayKey): number {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay()
}

/** One dated occurrence to count, with an optional weight (1 by default). */
export interface ActivityEvent {
  at: Date
  count?: number
}

/** Adds up events per calendar day of the device. */
export function countByDay(events: readonly ActivityEvent[]): Map<DayKey, number> {
  return events.reduce((days, event) => {
    const day = localDayKey(event.at)
    return days.set(day, (days.get(day) ?? 0) + (event.count ?? 1))
  }, new Map<DayKey, number>())
}

/** One cell of the activity grid. */
export interface ActivityDay {
  day: DayKey
  count: number
  /** Whether the day is after today: shown empty, it only completes the last week. */
  future: boolean
}

export interface ActivityGridOptions {
  today: DayKey
  /** Number of week columns, the current week included. */
  weeks: number
  /** First day of a week column: 0 for Sunday, 1 for Monday. */
  weekStart: number
}

/**
 * The grid of the last weeks, one array of seven days per week, oldest
 * first; the last week is the current one, completed with future days.
 */
export function activityGrid(
  counts: ReadonlyMap<DayKey, number>,
  options: ActivityGridOptions
): ActivityDay[][] {
  const sinceWeekStart = (dayOfWeek(options.today) - options.weekStart + 7) % 7
  const firstDay = shiftDay(options.today, -sinceWeekStart - (options.weeks - 1) * 7)
  return Array.from({ length: options.weeks }, (_, week) =>
    Array.from({ length: 7 }, (_day, weekday) => {
      const day = shiftDay(firstDay, week * 7 + weekday)
      return { day, count: counts.get(day) ?? 0, future: day > options.today }
    })
  )
}

/** First day of the grid `activityGrid` builds with the same options. */
export function activityGridStart(options: ActivityGridOptions): DayKey {
  const sinceWeekStart = (dayOfWeek(options.today) - options.weekStart + 7) % 7
  return shiftDay(options.today, -sinceWeekStart - (options.weeks - 1) * 7)
}

export interface ActivityStreaks {
  /**
   * Consecutive active days ending today, or ending yesterday when nothing
   * was done yet today (the streak is still alive until the day ends).
   */
  current: number
  /** Longest run of consecutive active days between `from` and `today`. */
  longest: number
}

/** Streaks of days with at least one event, between `from` and `today` inclusive. */
export function activityStreaks(
  counts: ReadonlyMap<DayKey, number>,
  range: { from: DayKey; today: DayKey }
): ActivityStreaks {
  const isActive = (day: DayKey) => (counts.get(day) ?? 0) > 0
  const runEndingAt = (day: DayKey): number => {
    let length = 0
    // Sequential walk with an early exit: no array method expresses it.
    for (
      let cursor = day;
      cursor >= range.from && isActive(cursor);
      cursor = shiftDay(cursor, -1)
    ) {
      length += 1
    }
    return length
  }

  const activeDays = [...counts.keys()].filter(
    (day) => day >= range.from && day <= range.today && isActive(day)
  )
  const runEnds = activeDays.filter((day) => day === range.today || !isActive(shiftDay(day, 1)))
  const longest = runEnds.reduce((best, day) => Math.max(best, runEndingAt(day)), 0)
  const current = isActive(range.today)
    ? runEndingAt(range.today)
    : runEndingAt(shiftDay(range.today, -1))
  return { current, longest }
}

/** Number of intensity levels of the grid, level 0 (no activity) included. */
export const activityLevels = 5

/**
 * Intensity level of a day, from 0 (nothing) to `activityLevels - 1`,
 * relative to the busiest day of the period.
 */
export function activityLevel(count: number, max: number): number {
  if (count <= 0 || max <= 0) return 0
  return Math.min(activityLevels - 1, Math.ceil((count / max) * (activityLevels - 1)))
}
