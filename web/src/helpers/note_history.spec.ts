import { expect, test } from 'vitest'
import { canStep, currentEntry, emptyHistory, step, visit } from './note_history'

const all = () => true

test('records visits and ignores reopening the current note', () => {
  const history = visit(visit(visit(emptyHistory, 'a'), 'b'), 'b')
  expect(history).toEqual({ entries: ['a', 'b'], index: 1 })
})

test('steps back and forward', () => {
  const history = visit(visit(visit(emptyHistory, 'a'), 'b'), 'c')
  const back = step(history, -1, all)
  expect(currentEntry(back)).toBe('b')
  expect(currentEntry(step(back, 1, all))).toBe('c')
})

test('a new visit drops the forward entries', () => {
  const history = step(visit(visit(emptyHistory, 'a'), 'b'), -1, all)
  expect(visit(history, 'c')).toEqual({ entries: ['a', 'c'], index: 1 })
})

test('skips notes that no longer exist', () => {
  const history = visit(visit(visit(emptyHistory, 'a'), 'gone'), 'c')
  expect(currentEntry(step(history, -1, (id) => id !== 'gone'))).toBe('a')
})

test('stays put at either end', () => {
  const history = visit(emptyHistory, 'a')
  expect(step(history, -1, all)).toBe(history)
  expect(canStep(history, 1, all)).toBe(false)
  expect(currentEntry(emptyHistory)).toBeNull()
})

test('keeps at most 100 entries', () => {
  const history = Array.from({ length: 150 }, (_, index) => `n${index}`).reduce(visit, emptyHistory)
  expect(history.entries).toHaveLength(100)
  expect(history.entries[0]).toBe('n50')
  expect(history.index).toBe(99)
})
