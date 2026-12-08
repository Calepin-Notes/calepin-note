import { expect, test } from 'vitest'
import { blockIndexForLine } from './source_lines'

test('picks the last block starting at or before the line', () => {
  expect(blockIndexForLine([1, 4, 9], 6)).toBe(1)
  expect(blockIndexForLine([1, 4, 9], 9)).toBe(2)
})

test('ignores blocks rendered out of order, such as footnotes', () => {
  expect(blockIndexForLine([1, 100, 200, 5], 150)).toBe(1)
})

test('falls back to the first block before any source line, and to -1 without blocks', () => {
  expect(blockIndexForLine([3, 8], 1)).toBe(0)
  expect(blockIndexForLine([], 4)).toBe(-1)
})
