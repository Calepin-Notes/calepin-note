import { expect, test } from 'vitest'
import { activityHistoryDays, activityWeeks, syncErrorCodes } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import {
  activityStats,
  classifyStatsError,
  dayIso,
  goneTaskChecks,
  hasDay,
  heatmapLevels,
  isTaskChecksRebuildDue,
  monthGroups,
  moveInHeatmap,
  msUntilNextDay,
  notesByDay,
  positionOfDay,
  seriesCount,
  statsNotice,
  taskChecksCutoff,
  tasksByDay,
  weekStartOf,
  type ActivityStatsDay,
} from './activity_stats'

/** Local noon of a day, as an ISO instant: stays on that day in any time zone. */
const at = (day: string) => new Date(dayIso(day)).toISOString()

// Thursday.
const today = '2026-12-10'
const stats = (notes: [string, number][], tasks: [string, number][], weekStart = 1) =>
  activityStats({ noteCounts: new Map(notes), taskCounts: new Map(tasks), today, weekStart })

test('weeks start on Monday in French and on Sunday in English', () => {
  expect(weekStartOf('fr')).toBe(1)
  expect(weekStartOf('en')).toBe(0)
})

test('gives a local timestamp inside the day', () => {
  expect(new Date(dayIso('2026-03-12')).getDate()).toBe(12)
  expect(new Date(dayIso('2026-03-12')).getMonth()).toBe(2)
})

test('the cache cutoff is the history window before now', () => {
  const now = new Date('2026-12-10T12:00:00.000Z')

  const cutoff = taskChecksCutoff(now)

  expect(cutoff).toBe('2025-12-04T12:00:00.000Z')
  expect((now.getTime() - Date.parse(cutoff)) / 86_400_000).toBe(activityHistoryDays)
})

test('counts notes per day of creation and skips unreadable dates', () => {
  const counts = notesByDay([
    { created_at: at('2026-12-09') },
    { created_at: at('2026-12-09') },
    { created_at: at('2026-12-10') },
    { created_at: 'nope' },
  ])

  expect([...counts]).toEqual([
    ['2026-12-09', 2],
    ['2026-12-10', 1],
  ])
})

test('adds up the tasks checked per day', () => {
  const counts = tasksByDay([
    { id: 'a', at: at('2026-12-09'), count: 2 },
    { id: 'b', at: at('2026-12-09'), count: 3 },
    { id: 'c', at: 'nope', count: 9 },
  ])

  expect([...counts]).toEqual([['2026-12-09', 5]])
})

test('nothing counted gives an empty grid of 52 weeks and no streak', () => {
  const result = stats([], [])

  expect(result.weeks).toHaveLength(activityWeeks)
  expect(result.weeks.every((week) => week.length === 7)).toBe(true)
  expect(result.notesCreated).toBe(0)
  expect(result.tasksChecked).toBe(0)
  expect(result.streaks).toEqual({ current: 0, longest: 0 })
})

test('the last week is the current one, completed with future days', () => {
  const last = stats([], []).weeks.at(-1) ?? []

  expect(last.map((day) => day.day)).toEqual([
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ])
  expect(last.map((day) => day.future)).toEqual([false, false, false, false, true, true, true])
})

test('a week starting on Sunday shifts the columns', () => {
  const weeks = stats([], [], 0).weeks

  expect(weeks.at(-1)?.[0]?.day).toBe('2026-12-06')
  expect(weeks[0]?.[0]?.day).toBe('2025-12-14')
})

test('places both series on their day and totals them over the weeks shown', () => {
  const result = stats(
    [
      ['2026-12-10', 2],
      ['2026-12-08', 1],
      ['2024-01-01', 7],
    ],
    [
      ['2026-12-10', 3],
      ['2025-01-01', 4],
    ]
  )

  const todayCell = result.weeks.at(-1)?.[3]
  expect(todayCell).toEqual({ day: today, notes: 2, tasks: 3, future: false })
  expect(result.notesCreated).toBe(3)
  expect(result.tasksChecked).toBe(3)
})

test('a day counts for the streaks with either a note or a task', () => {
  const result = stats(
    [
      ['2026-12-10', 1],
      ['2026-12-08', 1],
      ['2026-11-03', 1],
    ],
    [
      ['2026-12-09', 2],
      ['2026-11-01', 1],
      ['2026-11-02', 1],
      ['2026-11-04', 1],
    ]
  )

  expect(result.streaks).toEqual({ current: 3, longest: 4 })
})

test('activity before the first week shown does not extend a streak', () => {
  const first = stats([], []).weeks[0]?.[0]?.day ?? ''
  const result = stats(
    [
      [first, 1],
      ['2025-12-14', 1],
      ['2025-12-13', 1],
    ],
    []
  )

  expect(first).toBe('2025-12-15')
  expect(result.streaks.longest).toBe(1)
})

const day = (notes: number, tasks: number, future = false): ActivityStatsDay => ({
  day: '2026-12-10',
  notes,
  tasks,
  future,
})

test('reads the count of a series', () => {
  expect(seriesCount(day(2, 3), 'all')).toBe(5)
  expect(seriesCount(day(2, 3), 'notes')).toBe(2)
  expect(seriesCount(day(2, 3), 'tasks')).toBe(3)
})

test('levels are relative to the busiest day of the chosen series', () => {
  const weeks = [[day(0, 0), day(1, 7), day(4, 0)]]

  expect(heatmapLevels(weeks, 'all')).toEqual([[0, 4, 2]])
  expect(heatmapLevels(weeks, 'notes')).toEqual([[0, 1, 4]])
  expect(heatmapLevels(weeks, 'tasks')).toEqual([[0, 4, 0]])
})

test('levels of an empty grid are all zero', () => {
  expect(heatmapLevels([[day(0, 0)]], 'all')).toEqual([[0]])
  expect(heatmapLevels([], 'all')).toEqual([])
})

test('groups the week columns by the month they start in', () => {
  const groups = monthGroups(stats([], []).weeks)

  expect(groups[0]).toEqual({ month: '2025-12', day: '2025-12-15', span: 3 })
  expect(groups.at(-1)).toEqual({ month: '2026-12', day: '2026-12-07', span: 1 })
  expect(groups).toHaveLength(13)
  expect(groups.reduce((total, group) => total + group.span, 0)).toBe(activityWeeks)
})

test('no week gives no month group', () => {
  expect(monthGroups([])).toEqual([])
})

test('arrows move by a day or a week and stop at the edges', () => {
  const weeks = stats([], []).weeks

  expect(moveInHeatmap(weeks, { week: 5, weekday: 2 }, 'ArrowLeft')).toEqual({ week: 4, weekday: 2 })
  expect(moveInHeatmap(weeks, { week: 5, weekday: 2 }, 'ArrowRight')).toEqual({ week: 6, weekday: 2 })
  expect(moveInHeatmap(weeks, { week: 5, weekday: 2 }, 'ArrowUp')).toEqual({ week: 5, weekday: 1 })
  expect(moveInHeatmap(weeks, { week: 5, weekday: 2 }, 'ArrowDown')).toEqual({ week: 5, weekday: 3 })
  expect(moveInHeatmap(weeks, { week: 0, weekday: 0 }, 'ArrowLeft')).toEqual({ week: 0, weekday: 0 })
  expect(moveInHeatmap(weeks, { week: 0, weekday: 0 }, 'ArrowUp')).toEqual({ week: 0, weekday: 0 })
  expect(moveInHeatmap(weeks, { week: 0, weekday: 6 }, 'ArrowDown')).toEqual({ week: 0, weekday: 6 })
})

test('the focus never lands on a future day', () => {
  const weeks = stats([], []).weeks

  expect(moveInHeatmap(weeks, { week: 51, weekday: 3 }, 'ArrowDown')).toEqual({ week: 51, weekday: 3 })
  expect(moveInHeatmap(weeks, { week: 51, weekday: 3 }, 'ArrowRight')).toEqual({ week: 51, weekday: 3 })
  expect(moveInHeatmap(weeks, { week: 50, weekday: 5 }, 'ArrowRight')).toEqual({ week: 50, weekday: 5 })
})

test('Home and End jump to the first and the last week of the row', () => {
  const weeks = stats([], []).weeks

  expect(moveInHeatmap(weeks, { week: 20, weekday: 1 }, 'Home')).toEqual({ week: 0, weekday: 1 })
  expect(moveInHeatmap(weeks, { week: 20, weekday: 1 }, 'End')).toEqual({ week: 51, weekday: 1 })
  expect(moveInHeatmap(weeks, { week: 20, weekday: 5 }, 'End')).toEqual({ week: 50, weekday: 5 })
})

test('other keys do not move the focus', () => {
  expect(moveInHeatmap(stats([], []).weeks, { week: 1, weekday: 1 }, 'Enter')).toBeNull()
})

test('finds the position of a day, or nothing outside the grid', () => {
  const weeks = stats([], []).weeks

  expect(positionOfDay(weeks, today)).toEqual({ week: 51, weekday: 3 })
  expect(positionOfDay(weeks, '2025-12-15')).toEqual({ week: 0, weekday: 0 })
  expect(positionOfDay(weeks, '2020-01-01')).toBeNull()
})

test('classifies what stopped a refresh', () => {
  expect(classifyStatsError(new ApiError(0, 'E_NETWORK'))).toBe('offline')
  expect(classifyStatsError(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))).toBe('session')
  expect(classifyStatsError(new ApiError(409, syncErrorCodes.sessionUserMismatch))).toBe('session')
  expect(classifyStatsError(new ApiError(429, 'E_TOO_MANY_REQUESTS'))).toBe('error')
  expect(classifyStatsError(new ApiError(503, 'E_UNKNOWN'))).toBe('error')
  expect(classifyStatsError(new Error('IndexedDB'))).toBe('error')
})

test('offline without a cache asks for a connection, with one it is discreet', () => {
  expect(statsNotice('offline', false)).toEqual({ key: 'needsConnection', tone: 'prominent' })
  expect(statsNotice('offline', true)).toEqual({ key: 'offline', tone: 'discreet' })
})

test('a failed refresh is always discreet', () => {
  expect(statsNotice('error', true)).toEqual({ key: 'failed', tone: 'discreet' })
  expect(statsNotice('error', false)).toEqual({ key: 'failedNoCache', tone: 'discreet' })
  expect(statsNotice('session', true)).toEqual({ key: 'failed', tone: 'discreet' })
})

test('says when it is updating or up to date, and nothing before', () => {
  expect(statsNotice('fetching', true)).toEqual({ key: 'updating', tone: 'discreet' })
  expect(statsNotice('fresh', true)).toEqual({ key: 'updated', tone: 'discreet' })
  expect(statsNotice('idle', false)).toBeNull()
})

test('a refresh cut short is told as partial, never as up to date', () => {
  expect(statsNotice('partial', false)).toEqual({ key: 'partial', tone: 'discreet' })
  expect(statsNotice('partial', true)).toEqual({ key: 'partial', tone: 'discreet' })
})

test('counts the time left before the next calendar day', () => {
  expect(msUntilNextDay(new Date(2026, 11, 31, 23, 59, 59, 250))).toBe(750)
  // From midnight itself: a whole day, never zero (a timer would spin).
  const midnight = new Date(2026, 0, 1)
  expect(msUntilNextDay(midnight)).toBe(new Date(2026, 0, 2).getTime() - midnight.getTime())
})

test('knows the days the grid holds, future ones left out', () => {
  const { weeks } = activityStats({
    noteCounts: new Map(),
    taskCounts: new Map(),
    today: '2026-12-10',
    weekStart: 0,
  })

  expect(hasDay(weeks, '2026-12-10')).toBe(true)
  expect(hasDay(weeks, '2026-12-11')).toBe(false)
  expect(hasDay(weeks, '2020-01-01')).toBe(false)
})

test.each([
  [null, true],
  ['2026-12-09T12:00:00.001Z', false],
  ['2026-12-10T12:00:00.000Z', false],
  ['2026-12-09T12:00:00.000Z', true],
  ['2026-12-10T12:00:00.001Z', true],
  ['not a date', true],
])('a task check cache rebuilt at %s is to be rebuilt: %s', (rebuiltAt, due) => {
  expect(isTaskChecksRebuildDue(rebuiltAt, new Date('2026-12-10T12:00:00.000Z'))).toBe(due)
})

test('the entries gone are those of a known note that were not received again', () => {
  const cached = [
    { id: 'received', note_id: 'n1', at: at('2026-12-01'), count: 1 },
    { id: 'purged', note_id: 'n2', at: at('2026-12-01'), count: 1 },
    { id: 'from-an-older-server', at: at('2026-12-01'), count: 1 },
  ]

  expect(goneTaskChecks(cached, new Set(['received']))).toEqual(['purged'])
})
