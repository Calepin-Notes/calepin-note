import { expect, test } from 'vitest'
import { linearGrowth, timeGrowth } from '@calepin/shared/testing'
import { diffLines, foldDiff, hasChanges, maxEditDistance, type DiffLine } from './line_diff'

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

/** A text of `count` lines and the same one with a line changed near each end. */
function editedText(count: number): [before: string, after: string] {
  const lines = Array.from({ length: count }, (_, index) => `line ${index}`)
  const edited = lines.map((line, index) => (index === 10 || index === count - 10 ? `${line} edited` : line))
  return [lines.join('\n'), edited.join('\n')]
}

test('compares two texts with edits far apart in linear time', () => {
  const growth = timeGrowth({
    size: 10_000,
    input: editedText,
    run: ([before, after]) => diffLines(before, after),
  })

  expect(growth).toBeLessThan(linearGrowth)
})

test('two edits far apart in a 10 000-line text are two changed lines', () => {
  const diff = diffLines(...editedText(10_000))

  expect(diff.filter((line) => line.kind === 'removed').map((line) => line.text)).toEqual([
    'line 10',
    'line 9990',
  ])
  expect(diff.filter((line) => line.kind === 'added').map((line) => line.text)).toEqual([
    'line 10 edited',
    'line 9990 edited',
  ])
  expect(diff).toHaveLength(10_002)
})

test('finds the shortest edit among repeated lines', () => {
  expect(render('a\nb\nc\na\nb\nb\na', 'c\nb\na\nb\na\nc')).toEqual([
    '-a',
    '-b',
    ' c',
    '+b',
    ' a',
    ' b',
    '-b',
    ' a',
    '+c',
  ])
})

test('falls back to remove-then-add when the texts differ too much', () => {
  const size = maxEditDistance
  const before = Array.from({ length: size }, (_, index) => `old ${index}`).join('\n')
  const after = Array.from({ length: size }, (_, index) => `new ${index}`).join('\n')

  const lines = diffLines(`top\n${before}\nend`, `top\n${after}\nend`)

  expect(lines[0]).toEqual({ kind: 'same', text: 'top' })
  expect(lines[1]).toEqual({ kind: 'removed', text: 'old 0' })
  expect(lines[size + 1]).toEqual({ kind: 'added', text: 'new 0' })
  expect(lines.at(-1)).toEqual({ kind: 'same', text: 'end' })
  expect(lines).toHaveLength(2 * size + 2)
})

const same = (count: number, from = 0): DiffLine[] =>
  Array.from({ length: count }, (_, index) => ({ kind: 'same', text: `s${from + index}` }))

test('folds unchanged runs beyond 3 lines of context around each change', () => {
  const lines: DiffLine[] = [...same(10), { kind: 'added', text: 'x' }, ...same(10, 10)]

  const items = foldDiff(lines)

  expect(
    items.map((item) => (item.kind === 'fold' ? `fold ${item.start}+${item.count}` : item.line.text))
  ).toEqual(['fold 0+7', 's7', 's8', 's9', 'x', 's10', 's11', 's12', 'fold 14+7'])
})

test('keeps short unchanged runs between changes', () => {
  const lines: DiffLine[] = [{ kind: 'removed', text: 'a' }, ...same(6), { kind: 'added', text: 'b' }]

  expect(foldDiff(lines).every((item) => item.kind === 'line')).toBe(true)
})

test('never folds a single line', () => {
  const lines: DiffLine[] = [...same(4), { kind: 'added', text: 'x' }]

  expect(foldDiff(lines).map((item) => item.kind)).toEqual(['line', 'line', 'line', 'line', 'line'])
})

test('folds a diff without changes into one run, and nothing for no lines', () => {
  expect(foldDiff(same(5))).toEqual([{ kind: 'fold', start: 0, count: 5, lines: same(5) }])
  expect(foldDiff([])).toEqual([])
})

test('tells whether a diff has changes', () => {
  expect(hasChanges(diffLines('a', 'a'))).toBe(false)
  expect(hasChanges(diffLines('a', 'b'))).toBe(true)
})
