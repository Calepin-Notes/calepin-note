import { expect, test } from 'vitest'
import { keptActiveIndex, nextFocusIndex, rovingTabStop } from './roving_focus'

test('moves along the axis and wraps around', () => {
  expect(nextFocusIndex(0, 3, 'ArrowRight', 'horizontal')).toBe(1)
  expect(nextFocusIndex(2, 3, 'ArrowRight', 'horizontal')).toBe(0)
  expect(nextFocusIndex(0, 3, 'ArrowUp', 'vertical')).toBe(2)
})

test('stops at the ends of a list', () => {
  expect(nextFocusIndex(0, 3, 'ArrowDown', 'vertical', 'stop')).toBe(1)
  expect(nextFocusIndex(2, 3, 'ArrowDown', 'vertical', 'stop')).toBeNull()
  expect(nextFocusIndex(0, 3, 'ArrowUp', 'vertical', 'stop')).toBeNull()
  expect(nextFocusIndex(0, 3, 'End', 'vertical', 'stop')).toBe(2)
})

test('jumps to the ends with Home and End', () => {
  expect(nextFocusIndex(1, 4, 'Home', 'vertical')).toBe(0)
  expect(nextFocusIndex(1, 4, 'End', 'horizontal')).toBe(3)
})

test('ignores keys across the axis and other keys', () => {
  expect(nextFocusIndex(1, 3, 'ArrowDown', 'horizontal')).toBeNull()
  expect(nextFocusIndex(1, 3, 'a', 'vertical')).toBeNull()
  expect(nextFocusIndex(0, 0, 'Home', 'vertical')).toBeNull()
})

test('starts from an end when nothing is focused yet', () => {
  expect(nextFocusIndex(-1, 3, 'ArrowDown', 'vertical')).toBe(0)
  expect(nextFocusIndex(-1, 3, 'ArrowUp', 'vertical')).toBe(2)
})

test('keeps the highlighted option by key, or goes back to the first one', () => {
  expect(keptActiveIndex('b', ['x', 'a', 'b'])).toBe(2)
  expect(keptActiveIndex('gone', ['x', 'a'])).toBe(0)
  expect(keptActiveIndex(undefined, ['x'])).toBe(0)
  expect(keptActiveIndex('a', [])).toBe(0)
})

test('gives the tab stop to the focused item, then to the selected one, then to the first', () => {
  expect(rovingTabStop(['a', 'b', 'c'], 'b', 'c')).toBe('b')
  expect(rovingTabStop(['a', 'b', 'c'], 'gone', 'c')).toBe('c')
  expect(rovingTabStop(['a', 'b', 'c'], null, null)).toBe('a')
  expect(rovingTabStop([], 'b', null)).toBeNull()
})
