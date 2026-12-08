import { expect, test } from 'vitest'
import { diffLines, hasChanges, maxDiffCells } from './line_diff'

const render = (before: string, after: string) =>
  diffLines(before, after).map(({ kind, text }) => `${{ same: ' ', added: '+', removed: '-' }[kind]}${text}`)

test('marks every line as kept for equal texts', () => {
  expect(render('a\nb', 'a\nb')).toEqual([' a', ' b'])
})

test('returns nothing for two empty texts', () => {
  expect(diffLines('', '')).toEqual([])
})

test('shows a whole text as added from empty', () => {
  expect(render('', 'a\nb')).toEqual(['+a', '+b'])
})

test('shows a whole text as removed to empty', () => {
  expect(render('a\nb', '')).toEqual(['-a', '-b'])
})

test('puts a changed line as removed then added, keeping its neighbours', () => {
  expect(render('a\nb\nc', 'a\nB\nc')).toEqual([' a', '-b', '+B', ' c'])
})

test('finds insertions and deletions in the middle', () => {
  expect(render('a\nb\nc\nd', 'a\nc\nx\nd')).toEqual([' a', '-b', ' c', '+x', ' d'])
})

test('ignores line ending differences', () => {
  expect(render('a\r\nb', 'a\nb')).toEqual([' a', ' b'])
})

test('falls back to remove-then-add beyond the size limit', () => {
  const size = Math.ceil(Math.sqrt(maxDiffCells)) + 1
  const before = Array.from({ length: size }, (_, index) => `old ${index}`).join('\n')
  const after = Array.from({ length: size }, (_, index) => `new ${index}`).join('\n')

  const lines = diffLines(`top\n${before}`, `top\n${after}`)

  expect(lines[0]).toEqual({ kind: 'same', text: 'top' })
  expect(lines[1]).toEqual({ kind: 'removed', text: 'old 0' })
  expect(lines.at(-1)).toEqual({ kind: 'added', text: `new ${size - 1}` })
})

test('tells whether a diff has changes', () => {
  expect(hasChanges(diffLines('a', 'a'))).toBe(false)
  expect(hasChanges(diffLines('a', 'b'))).toBe(true)
})
