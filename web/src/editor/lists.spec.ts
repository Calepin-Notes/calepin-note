import { expect, test } from 'vitest'
import { EditorState } from '@codemirror/state'
import { listNumbering } from './lists'

function edit(doc: string, from: number, to: number, insert: string, userEvent = 'input'): string {
  const state = EditorState.create({ doc, extensions: listNumbering })
  return state.update({ changes: { from, to, insert }, userEvent }).state.doc.toString()
}

test('renumbers the following items when an item is inserted', () => {
  const doc = '1. a\n2. b'
  expect(edit(doc, 4, 4, '\n1. x')).toBe('1. a\n2. x\n3. b')
})

test('renumbers after an item is deleted', () => {
  const doc = '1. a\n2. b\n3. c'
  expect(edit(doc, 4, 9, '', 'delete')).toBe('1. a\n2. c')
})

test('leaves lists alone on undo, redo or programmatic changes', () => {
  const doc = '1. a\n1. b'
  expect(edit(doc, 9, 9, '!', 'undo')).toBe('1. a\n1. b!')
  const state = EditorState.create({ doc, extensions: listNumbering })
  expect(state.update({ changes: { from: 9, insert: '!' } }).state.doc.toString()).toBe('1. a\n1. b!')
})

test('does not touch prose edits far from lists', () => {
  const doc = 'text\n\n1. a\n1. b'
  expect(edit(doc, 0, 0, 'x')).toBe('xtext\n\n1. a\n1. b')
})

test('renumbers a list typed under a block whose code holds another fence', () => {
  const doc = '`````\n~~~\n`````\n1. a\n2. b'
  expect(edit(doc, 20, 20, '\n1. x')).toBe('`````\n~~~\n`````\n1. a\n2. x\n3. b')
})
