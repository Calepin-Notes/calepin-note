import { expect, test } from 'vitest'
import { fencedLines, noteTasks, toggleTaskLine } from './task_toggle'

test('checks and unchecks a task', () => {
  expect(toggleTaskLine('a\n- [ ] buy', 2)).toBe('a\n- [x] buy')
  expect(toggleTaskLine('  1. [X] done', 1)).toBe('  1. [ ] done')
  expect(toggleTaskLine('> - [ ] quoted', 1)).toBe('> - [x] quoted')
})

test('leaves other lines and missing lines alone', () => {
  expect(toggleTaskLine('- item [ ]', 1)).toBe('- item [ ]')
  expect(toggleTaskLine('- [ ] a', 5)).toBe('- [ ] a')
  expect(toggleTaskLine('', 0)).toBe('')
})

test('lists the tasks of a body with their line and state', () => {
  const body = '# Plan\n\n- [ ] buy milk\n* [x] call Bob\n1. [ ]  write report\n- not a task'
  expect(noteTasks(body)).toEqual([
    { line: 3, text: 'buy milk', done: false },
    { line: 4, text: 'call Bob', done: true },
    { line: 5, text: 'write report', done: false },
  ])
})

test('ignores tasks inside fenced code blocks', () => {
  expect(noteTasks('```\n- [ ] in code\n```\n- [ ] real')).toEqual([{ line: 4, text: 'real', done: false }])
})

test('marks fenced lines, fences included', () => {
  expect(fencedLines(['a', '```', 'b', '```', 'c'])).toEqual([false, true, true, true, false])
})
