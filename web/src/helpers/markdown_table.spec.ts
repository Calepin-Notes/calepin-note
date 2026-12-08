import { expect, test } from 'vitest'
import {
  alignColumn,
  cellAt,
  deleteColumn,
  deleteRow,
  formatTable,
  insertColumn,
  insertRow,
  isDelimiterRow,
  moveColumn,
  moveRow,
  parseTable,
  splitRow,
  type MarkdownTable,
} from './markdown_table'

const sample = (): MarkdownTable => ({
  rows: [
    ['Name', 'Qty'],
    ['apple', '3'],
    ['kiwi', '12'],
  ],
  aligns: ['none', 'right'],
})

test('splits rows on unescaped pipes, with or without outer pipes', () => {
  expect(splitRow('| a | b \\| c |')).toEqual(['a', 'b \\| c'])
  expect(splitRow('a | b')).toEqual(['a', 'b'])
  expect(splitRow('|  |')).toEqual([''])
})

test('detects delimiter rows', () => {
  expect(isDelimiterRow('| --- | :-: | --: |')).toBe(true)
  expect(isDelimiterRow('| a | --- |')).toBe(false)
})

test('parses a table with alignments and pads short rows', () => {
  expect(parseTable(['| Name | Qty |', '| --- | --: |', '| apple | 3 |', '| kiwi |'])).toEqual({
    rows: [
      ['Name', 'Qty'],
      ['apple', '3'],
      ['kiwi', ''],
    ],
    aligns: ['none', 'right'],
  })
})

test('returns null without a delimiter line', () => {
  expect(parseTable(['| a |', '| b |'])).toBeNull()
  expect(parseTable([])).toBeNull()
})

test('formats a table with aligned columns', () => {
  expect(formatTable(sample())).toEqual([
    '| Name  | Qty |',
    '| ----- | --: |',
    '| apple |   3 |',
    '| kiwi  |  12 |',
  ])
})

test('formats centered and left columns', () => {
  const table = alignColumn(alignColumn(sample(), 0, 'center'), 1, 'left')
  expect(formatTable(table)).toEqual([
    '| Name  | Qty |',
    '| :---: | :-- |',
    '| apple | 3   |',
    '| kiwi  | 12  |',
  ])
})

test('finds the cell under the cursor', () => {
  expect(cellAt('| a | b |', 0, 6)).toEqual({ row: 0, column: 1 })
  expect(cellAt('| a | b |', 3, 2)).toEqual({ row: 2, column: 0 })
  expect(cellAt('a | b', 2, 0)).toEqual({ row: 1, column: 0 })
})

test('inserts and deletes rows, keeping the header', () => {
  expect(insertRow(sample(), 0).rows[1]).toEqual(['', ''])
  expect(deleteRow(sample(), 1).rows).toEqual([
    ['Name', 'Qty'],
    ['kiwi', '12'],
  ])
  expect(deleteRow(sample(), 0)).toEqual(sample())
})

test('moves body rows but never above the header', () => {
  expect(moveRow(sample(), 2, -1).rows[1]).toEqual(['kiwi', '12'])
  expect(moveRow(sample(), 1, -1)).toEqual(sample())
  expect(moveRow(sample(), 2, 1).rows).toEqual(sample().rows)
})

test('inserts, deletes and moves columns with their alignment', () => {
  expect(insertColumn(sample(), 0).rows[0]).toEqual(['Name', '', 'Qty'])
  expect(insertColumn(sample(), 0).aligns).toEqual(['none', 'none', 'right'])
  expect(deleteColumn(sample(), 0)).toEqual({ rows: [['Qty'], ['3'], ['12']], aligns: ['right'] })
  expect(moveColumn(sample(), 1, -1).aligns).toEqual(['right', 'none'])
  expect(moveColumn(sample(), 1, -1).rows[0]).toEqual(['Qty', 'Name'])
})

test('keeps the last column', () => {
  const single = { rows: [['a']], aligns: ['none' as const] }
  expect(deleteColumn(single, 0)).toEqual(single)
})
