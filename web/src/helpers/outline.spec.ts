import { expect, test } from 'vitest'
import type { Heading } from './headings'
import { currentHeadingIndex, outlineDepths } from './outline'

const heading = (level: number, line: number): Heading => ({
  level,
  line,
  text: `H${line}`,
  slug: `h${line}`,
})
const headings = [heading(2, 3), heading(3, 8), heading(2, 15)]

test('finds the section holding a line', () => {
  expect(currentHeadingIndex(headings, 3)).toBe(0)
  expect(currentHeadingIndex(headings, 10)).toBe(1)
  expect(currentHeadingIndex(headings, 99)).toBe(2)
})

test('gives -1 above the first heading or without headings', () => {
  expect(currentHeadingIndex(headings, 1)).toBe(-1)
  expect(currentHeadingIndex([], 5)).toBe(-1)
})

test('indents headings from the highest level used', () => {
  expect(outlineDepths(headings)).toEqual([0, 1, 0])
  expect(outlineDepths([])).toEqual([])
})
