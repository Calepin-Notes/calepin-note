import { expect, test } from 'vitest'
import { ensureSyntaxTree } from '@codemirror/language'
import type { StateCommand } from '@codemirror/state'
import { markdownSupport } from './markdown_support'
import { tableAt, tableCommands } from './tables'
import { show, stateOf } from './test_state'

function runOnTable(command: StateCommand, marked: string): string {
  let state = stateOf(marked, markdownSupport())
  ensureSyntaxTree(state, state.doc.length, 5000)
  command({ state, dispatch: (transaction) => (state = transaction.state) })
  return show(state)
}

// `[]` marks the cursor (a bare `|` would be read as a table pipe).
const table = '| a | b |\n| - | - |\n| 1 | []2 |'

test('finds the table and cell under the cursor', () => {
  const state = stateOf(table, markdownSupport())
  ensureSyntaxTree(state, state.doc.length, 5000)
  expect(tableAt(state)?.cell).toEqual({ row: 1, column: 1 })
  expect(tableAt(stateOf('text|', markdownSupport()))).toBeNull()
})

test('formats the table and keeps the cursor in its cell', () => {
  expect(runOnTable(tableCommands.format, table)).toBe('| a   | b   |\n| --- | --- |\n| 1   | |2   |')
})

test('aligns the current column', () => {
  expect(runOnTable(tableCommands.align('right'), table)).toBe('| a   |   b |\n| --- | --: |\n| 1   | |  2 |')
})

test('adds a row below and moves into it', () => {
  expect(runOnTable(tableCommands.insertRowAfter, table)).toBe(
    '| a   | b   |\n| --- | --- |\n| 1   | 2   |\n|     | |    |'
  )
})

test('adds and deletes columns', () => {
  expect(runOnTable(tableCommands.insertColumnAfter, table)).toBe(
    '| a   | b   |     |\n| --- | --- | --- |\n| 1   | 2   | |    |'
  )
  expect(runOnTable(tableCommands.deleteColumn, table)).toBe('| a   |\n| --- |\n| |1   |')
})

test('moves a column left', () => {
  expect(runOnTable(tableCommands.moveColumnLeft, table)).toBe('| b   | a   |\n| --- | --- |\n| |2   | 1   |')
})

test('does nothing outside a table', () => {
  expect(runOnTable(tableCommands.format, 'plain[]')).toBe('plain|')
})
