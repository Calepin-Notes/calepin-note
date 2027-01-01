import { expect, test } from 'vitest'
import { commonKind, itemKindOf, selectedItems, withLineEdits } from './list_conversion'

test('tells the kind of an item, quoted or indented', () => {
  expect(itemKindOf('- a')).toBe('bullet')
  expect(itemKindOf('  3) a')).toBe('ordered')
  expect(itemKindOf('> * [X] a')).toBe('task')
  expect(itemKindOf('1. [ ] a')).toBe('task')
  expect(itemKindOf('-')).toBe('bullet')
  expect(itemKindOf('- [link](x)')).toBe('bullet')
  expect(itemKindOf('-a')).toBeNull()
  expect(itemKindOf('')).toBeNull()
})

test('a common kind needs every item to share it', () => {
  const items = [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
  ]
  expect(commonKind(['- a', '* b'], items)).toBe('bullet')
  expect(commonKind(['- a', '- [ ] b'], items)).toBeNull()
  expect(commonKind([], [])).toBeNull()
})

test('selected lines become items, except blank ones and what is inside a selected item', () => {
  const lines = ['- a', '', '  more', 'plain', '', 'last']
  expect(selectedItems(lines, [{ start: 0, end: 3 }], [0, 1, 2, 3, 4, 5])).toEqual([
    { start: 0, end: 3 },
    { start: 3, end: 4 },
    { start: 5, end: 6 },
  ])
})

test('makes several edits on one line and the next', () => {
  const edits = [
    { line: 0, from: 0, to: 0, insert: 'x\n' },
    { line: 0, from: 0, to: 2, insert: '' },
    { line: 1, from: 0, to: 1, insert: '*' },
  ]
  expect(withLineEdits(['- a', '- b'], edits)).toBe('x\na\n* b')
})
