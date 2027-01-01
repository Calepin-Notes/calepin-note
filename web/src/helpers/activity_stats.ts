import {
  activityGrid,
  activityGridStart,
  activityHistoryDays,
  activityLevel,
  activityStreaks,
  activityWeeks,
  countByDay,
  type ActivityStreaks,
  type DayKey,
  type Locale,
  type TaskCheck,
  type Uuid,
} from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { classifySyncError } from './sync_errors'

/**
 * View model of the activity statistics (SPEC §8.4): notes created and
 * tasks checked per calendar day of the device, over the last 52 weeks.
 */

/** First day of a week column per language: 0 is Sunday, 1 is Monday. */
const weekStarts: Record<Locale, number> = { fr: 1, en: 0 }

export function weekStartOf(locale: Locale): number {
  return weekStarts[locale]
}

/** A local timestamp in the middle of a day, for the date formatter. */
export function dayIso(day: DayKey): string {
  return `${day}T12:00:00`
}

/** Time left before the next calendar day of the device, whatever the length of today. */
export function msUntilNextDay(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
}

/** Oldest instant the task check cache keeps: the history window before `now`. */
export function taskChecksCutoff(now: Date): string {
  return new Date(now.getTime() - activityHistoryDays * 86_400_000).toISOString()
}

/** Time between two rebuilds of the task check cache from the whole history. */
const taskChecksRebuildInterval = 86_400_000

/**
 * Whether the task check cache is to be read again from the start: the server
 * only tells about new entries, never about those that left with a purged
 * note. Never rebuilt, or dated in the future by a wrong clock: due.
 */
export function isTaskChecksRebuildDue(rebuiltAt: string | null, now: Date): boolean {
  if (rebuiltAt === null) return true
  const age = now.getTime() - new Date(rebuiltAt).getTime()
  return !(age >= 0 && age < taskChecksRebuildInterval)
}

/**
 * The cached entries a rebuild did not receive: their note was purged. Those
 * without a note id come from a server that computed them from the history,
 * of which only the last revisions are kept: they stay until they leave the
 * window, their absence proves nothing.
 */
export function goneTaskChecks(cached: readonly TaskCheck[], received: ReadonlySet<Uuid>): Uuid[] {
  return cached
    .filter((check) => check.note_id !== undefined && !received.has(check.id))
    .map((check) => check.id)
}

/** Notes created per day; an unreadable date counts nowhere. */
export function notesByDay(notes: readonly { created_at: string }[]): Map<DayKey, number> {
  return countByDay(
    notes
      .map((note) => ({ at: new Date(note.created_at) }))
      .filter((event) => !Number.isNaN(event.at.getTime()))
  )
}

/** Tasks checked per day. */
export function tasksByDay(checks: readonly TaskCheck[]): Map<DayKey, number> {
  return countByDay(
    checks
      .map((check) => ({ at: new Date(check.at), count: check.count }))
      .filter((event) => !Number.isNaN(event.at.getTime()))
  )
}

export interface ActivityStatsDay {
  day: DayKey
  notes: number
  tasks: number
  /** After today: only completes the last week. */
  future: boolean
}

export interface ActivityStats {
  /** Week columns, oldest first, seven days each. */
  weeks: ActivityStatsDay[][]
  /** Totals over the weeks shown. */
  notesCreated: number
  tasksChecked: number
  /** A day is active when a note was created or a task checked. */
  streaks: ActivityStreaks
}

export interface ActivityStatsInput {
  noteCounts: ReadonlyMap<DayKey, number>
  taskCounts: ReadonlyMap<DayKey, number>
  today: DayKey
  weekStart: number
}

export function activityStats(input: ActivityStatsInput): ActivityStats {
  const { noteCounts, taskCounts, today, weekStart } = input
  const options = { today, weekStart, weeks: activityWeeks }
  const both = new Map(
    [...new Set([...noteCounts.keys(), ...taskCounts.keys()])].map((day) => [
      day,
      (noteCounts.get(day) ?? 0) + (taskCounts.get(day) ?? 0),
    ])
  )
  const weeks = activityGrid(both, options).map((week) =>
    week.map(({ day, future }) => ({
      day,
      future,
      notes: future ? 0 : (noteCounts.get(day) ?? 0),
      tasks: future ? 0 : (taskCounts.get(day) ?? 0),
    }))
  )
  const days = weeks.flat()
  return {
    weeks,
    notesCreated: days.reduce((total, day) => total + day.notes, 0),
    tasksChecked: days.reduce((total, day) => total + day.tasks, 0),
    streaks: activityStreaks(both, { from: activityGridStart(options), today }),
  }
}

/** What the heatmap colours: both series added up, or one of them. */
export const activitySeries = ['all', 'notes', 'tasks'] as const
export type ActivitySeries = (typeof activitySeries)[number]

export function seriesCount(day: ActivityStatsDay, series: ActivitySeries): number {
  if (series === 'notes') return day.notes
  return series === 'tasks' ? day.tasks : day.notes + day.tasks
}

/** Intensity level of each day (`activityLevel`), relative to the busiest day of the series. */
export function heatmapLevels(weeks: readonly ActivityStatsDay[][], series: ActivitySeries): number[][] {
  const max = weeks.flat().reduce((best, day) => Math.max(best, seriesCount(day, series)), 0)
  return weeks.map((week) => week.map((day) => activityLevel(seriesCount(day, series), max)))
}

/** Consecutive week columns starting in the same month: one column header. */
export interface MonthGroup {
  /** `YYYY-MM`. */
  month: string
  /** First day of the first week of the group. */
  day: DayKey
  /** Number of week columns. */
  span: number
}

export function monthGroups(weeks: readonly ActivityStatsDay[][]): MonthGroup[] {
  return weeks.reduce<MonthGroup[]>((groups, week) => {
    const day = week[0]?.day ?? ''
    const month = day.slice(0, 7)
    const last = groups.at(-1)
    if (last?.month !== month) return [...groups, { month, day, span: 1 }]
    return [...groups.slice(0, -1), { ...last, span: last.span + 1 }]
  }, [])
}

export interface HeatmapPosition {
  week: number
  weekday: number
}

const moves: Record<string, (from: HeatmapPosition, lastWeek: number) => HeatmapPosition> = {
  ArrowLeft: (from) => ({ ...from, week: from.week - 1 }),
  ArrowRight: (from) => ({ ...from, week: from.week + 1 }),
  ArrowUp: (from) => ({ ...from, weekday: from.weekday - 1 }),
  ArrowDown: (from) => ({ ...from, weekday: from.weekday + 1 }),
  Home: (from) => ({ ...from, week: 0 }),
  End: (from, lastWeek) => ({ ...from, week: lastWeek }),
}

/**
 * Day to focus after a key in the heatmap (WAI-ARIA grid): arrows move by a
 * day or a week, Home and End jump to the first and the last week. The
 * focus stays where it is at an edge, and never lands on a future day (End
 * then stops one week earlier). `null` when the key does not move it.
 */
export function moveInHeatmap(
  weeks: readonly ActivityStatsDay[][],
  from: HeatmapPosition,
  key: string
): HeatmapPosition | null {
  const move = moves[key]
  if (!move) return null
  const isDay = (position: HeatmapPosition) => weeks[position.week]?.[position.weekday]?.future === false
  const target = move(from, weeks.length - 1)
  if (isDay(target)) return target
  const earlier = { ...target, week: target.week - 1 }
  return key === 'End' && isDay(earlier) ? earlier : from
}

/** Whether the grid holds a day the user can point at (a future day only fills the last week). */
export function hasDay(weeks: readonly ActivityStatsDay[][], day: DayKey): boolean {
  return weeks.some((days) => days.some((candidate) => candidate.day === day && !candidate.future))
}

/** Position of a day in the grid, or `null` when it is not shown. */
export function positionOfDay(weeks: readonly ActivityStatsDay[][], day: DayKey): HeatmapPosition | null {
  const week = weeks.findIndex((days) => days.some((candidate) => candidate.day === day))
  if (week < 0) return null
  return { week, weekday: weeks[week]?.findIndex((candidate) => candidate.day === day) ?? 0 }
}

/**
 * Where the task series stands with the server:
 * - `idle` nothing asked yet, `fetching` a refresh is running, `fresh` it went through;
 * - `partial`: the refresh stopped at its call budget with more history to come (next visit);
 * - `offline`: no connection, the cache is shown;
 * - `session`: the session expired or belongs to another account (the sync alert offers to sign in again);
 * - `error`: the server or the local database failed (5xx, 429…), the cache is shown.
 */
export type TaskChecksRemote = 'idle' | 'fetching' | 'fresh' | 'partial' | 'offline' | 'session' | 'error'

export function classifyStatsError(
  error: unknown
): Exclude<TaskChecksRemote, 'idle' | 'fetching' | 'fresh' | 'partial'> {
  if (!(error instanceof ApiError)) return 'error'
  const problem = classifySyncError(error)
  if (problem === 'offline') return 'offline'
  return problem === 'auth' || problem === 'account' ? 'session' : 'error'
}

/** Notice shown under the heatmap about the task series. */
export interface StatsNotice {
  /** i18n key under `stats.notice`. */
  key: 'needsConnection' | 'offline' | 'failed' | 'failedNoCache' | 'updating' | 'updated' | 'partial'
  /** `prominent`: the series is missing; `discreet`: a line of small text. */
  tone: 'prominent' | 'discreet'
}

/** `null` when there is nothing to say. `hasCache`: a fetch went through at least once. */
export function statsNotice(remote: TaskChecksRemote, hasCache: boolean): StatsNotice | null {
  if (remote === 'offline') {
    return hasCache ? { key: 'offline', tone: 'discreet' } : { key: 'needsConnection', tone: 'prominent' }
  }
  if (remote === 'error' || remote === 'session') {
    return { key: hasCache ? 'failed' : 'failedNoCache', tone: 'discreet' }
  }
  const settled: Partial<Record<TaskChecksRemote, StatsNotice['key']>> = {
    fetching: 'updating',
    fresh: 'updated',
    partial: 'partial',
  }
  const key = settled[remote]
  return key ? { key, tone: 'discreet' } : null
}
