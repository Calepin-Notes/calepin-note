import { expect, test } from 'vitest'
import { maxLoggedTaskChecks } from '@calepin/shared'
import { loggedTaskChecks, mergeTaskLogs, taskLog, withoutTasksDone, type TaskLogEntry } from './task_log'

const monday = '2026-12-07T09:00:00.000Z'
const tuesday = '2026-12-08T09:00:00.000Z'

/** The log of successive versions of a note, one date per change. */
function logOf(...versions: (readonly [at: string, body: string])[]): TaskLogEntry[] {
  return versions.flatMap(([at, body], index) => {
    const previous = versions[index - 1]
    return previous ? taskLog(previous[1], body, at) : []
  })
}

test('logs nothing for a change that leaves the checked tasks alone', () => {
  expect(taskLog('- [ ] a\ntext', '- [ ] a\nother text', monday)).toEqual([])
  expect(taskLog('- [x] milk', '- [x] oat milk', monday)).toEqual([])
})

test('logs nothing for a new note, whatever it already contains', () => {
  expect(taskLog(undefined, '- [x] imported', monday)).toEqual([])
})

test('dates each check when it was made', () => {
  const log = logOf(['', '- [ ] a\n- [ ] b'], [monday, '- [x] a\n- [ ] b'], [tuesday, '- [x] a\n- [x] b'])

  expect(loggedTaskChecks(log)).toEqual([
    { at: monday, count: 1 },
    { at: tuesday, count: 1 },
  ])
})

test('groups the tasks checked at the same moment', () => {
  expect(loggedTaskChecks(taskLog('- [ ] a\n- [ ] b', '- [x] a\n- [x] b', monday))).toEqual([
    { at: monday, count: 2 },
  ])
})

test('a task unchecked before the push counts nothing', () => {
  const log = logOf(['', '- [ ] a'], [monday, '- [x] a'], [tuesday, '- [ ] a'])

  expect(loggedTaskChecks(log)).toEqual([])
})

test('a task checked again counts on the day of its last check', () => {
  const log = logOf(['', '- [ ] a'], [monday, '- [x] a'], [monday, '- [ ] a'], [tuesday, '- [x] a'])

  expect(loggedTaskChecks(log)).toEqual([{ at: tuesday, count: 1 }])
})

test('a checked task cut then pasted back is not a new check', () => {
  const log = logOf(['', '- [x] a\ntext'], [monday, 'text'], [tuesday, 'text\n- [x] a'])

  expect(loggedTaskChecks(log)).toEqual([])
})

test('a checked list converted to bullets then undone is not checked again', () => {
  const log = logOf(['', '- [x] a\n- [x] b'], [monday, '- a\n- b'], [tuesday, '- [x] a\n- [x] b'])

  expect(loggedTaskChecks(log)).toEqual([])
})

test('sends the latest checks only, within the limit of the protocol', () => {
  const changes = { added: [], unchecked: [], removed: [] }
  const log = Array.from({ length: maxLoggedTaskChecks + 1 }, (_, index) => ({
    ...changes,
    checked: [`task ${index}`],
    at: new Date(Date.parse(monday) + index).toISOString(),
  }))

  const checks = loggedTaskChecks(log)

  expect(checks).toHaveLength(maxLoggedTaskChecks)
  expect(checks[0]?.at).toBe(log[1]?.at)
})

test('merges the logs of the entries of a note, unknown when one has none', () => {
  const [first, second] = [taskLog('- [ ] a', '- [x] a', monday), taskLog('- [ ] b', '- [x] b', tuesday)]

  expect(mergeTaskLogs([{ task_log: first }, { task_log: [] }, { task_log: second }])).toEqual([
    ...first,
    ...second,
  ])
  expect(mergeTaskLogs([{ task_log: first }, {}])).toBeUndefined()
})

test('leaves out the tasks a body already has checked', () => {
  const log = taskLog('- [ ] a\n- [ ] b', '- [x] a\n- [x] b\n- [x] c', monday)

  expect(loggedTaskChecks(withoutTasksDone(log, '- [x] a\n- [x] c'))).toEqual([{ at: monday, count: 1 }])
})
