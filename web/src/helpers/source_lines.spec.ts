import { expect, test } from 'vitest'
import { blockIndexForLine, lineAtScroll } from './source_lines'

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

test('gives the source line of the last block above the scroll position', () => {
  const blocks = [
    { line: 1, top: 0 },
    { line: 5, top: 120 },
    { line: 12, top: 400 },
  ]
  expect(lineAtScroll(blocks, 130)).toBe(5)
  expect(lineAtScroll(blocks, 395)).toBe(12)
})

test('gives line 1 before any block and without blocks', () => {
  expect(lineAtScroll([{ line: 3, top: 50 }], 0)).toBe(1)
  expect(lineAtScroll([], 200)).toBe(1)
})
