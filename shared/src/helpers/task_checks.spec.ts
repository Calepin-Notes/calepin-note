import { expect, test } from 'vitest'
import { countNewlyCheckedTasks, markdownTasks, taskChanges } from './task_checks.js'

test('lists the tasks of a body with their line and state', () => {
  const body = '# Plan\n\n- [ ] write\n- [x] read\n1. [X] numbered\n> - [ ] quoted'

  expect(markdownTasks(body)).toEqual([
    { line: 3, text: 'write', done: false },
    { line: 4, text: 'read', done: true },
    { line: 5, text: 'numbered', done: true },
    { line: 6, text: 'quoted', done: false },
  ])
})

test('ignores tasks inside fenced code blocks', () => {
  const body = '```md\n- [x] example\n```\n- [x] real'

  expect(markdownTasks(body)).toEqual([{ line: 4, text: 'real', done: true }])
})

test('returns no task for an empty body or plain lists', () => {
  expect(markdownTasks('')).toEqual([])
  expect(markdownTasks('- item\n- [link](x)')).toEqual([])
})

test('counts the tasks after a block that holds the other fence character', () => {
  const body = '```\n~~~\n- [x] in code\n```\n- [x] real'

  expect(markdownTasks(body)).toEqual([{ line: 5, text: 'real', done: true }])
  expect(countNewlyCheckedTasks('', body)).toBe(1)
})

test('ignores the code of a deeply nested item, and counts the tasks after it', () => {
  const body =
    '1. a\n   - b\n     - c\n\n       ```\n       - [x] code\n       ```\n     - [x] real'

  expect(markdownTasks(body)).toEqual([{ line: 8, text: 'real', done: true }])
  expect(countNewlyCheckedTasks('', body)).toBe(1)
})

test('counts a task checked between two versions', () => {
  expect(countNewlyCheckedTasks('- [ ] a\n- [ ] b', '- [x] a\n- [ ] b')).toBe(1)
})

test('counts several tasks checked at once', () => {
  expect(countNewlyCheckedTasks('- [ ] a\n- [ ] b', '- [x] a\n- [X] b')).toBe(2)
})

test('counts a task added already checked', () => {
  expect(countNewlyCheckedTasks('', '- [x] done on paper')).toBe(1)
})

test('counts nothing when checked tasks are only moved or edited around', () => {
  const before = '- [x] a\n- [ ] b\n- [x] c'
  const after = 'intro\n\n- [x] c\n- [ ] b\n- [x] a'

  expect(countNewlyCheckedTasks(before, after)).toBe(0)
})

test('never counts negatively when tasks are unchecked or removed', () => {
  expect(countNewlyCheckedTasks('- [x] a\n- [x] b', '- [ ] a')).toBe(0)
})

test('counts duplicates of the same text separately', () => {
  expect(countNewlyCheckedTasks('- [x] call\n- [ ] call', '- [x] call\n- [x] call')).toBe(1)
})

test('counts a check and ignores an uncheck in the same change', () => {
  expect(countNewlyCheckedTasks('- [x] a\n- [ ] b', '- [ ] a\n- [x] b')).toBe(1)
})

test('counts nothing when the text of a checked task is edited', () => {
  expect(countNewlyCheckedTasks('- [x] buy milk\n- [ ] b', '- [x] buy oat milk\n- [ ] b')).toBe(0)
})

test('counts a task checked next to a checked one that is reworded', () => {
  expect(countNewlyCheckedTasks('- [x] milk\n- [ ] b', '- [x] oat milk\n- [x] b')).toBe(1)
})

test('counts a task checked while another checked one is removed', () => {
  expect(countNewlyCheckedTasks('- [x] a\n- [ ] b', '- [x] b')).toBe(1)
})

test('tells checked, added, unchecked and removed tasks apart', () => {
  expect(taskChanges('- [ ] a\n- [x] b', '- [x] a\n- [ ] b\n- [x] c')).toEqual({
    checked: ['a'],
    added: ['c'],
    unchecked: ['b'],
    removed: [],
  })
  expect(taskChanges('- [x] a\n- [x] a', '- [x] a')).toEqual({
    checked: [],
    added: [],
    unchecked: [],
    removed: ['a'],
  })
})

test('lists no change between two identical bodies', () => {
  expect(taskChanges('- [x] a', '- [x] a')).toEqual({
    checked: [],
    added: [],
    unchecked: [],
    removed: [],
  })
})
