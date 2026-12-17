import { expect, test } from 'vitest'
import { decodeDraggedIds, dragKindOf, dragTypes, encodeDraggedIds, noteLinksText, notebookDragText } from './drag'

test('round-trips dragged ids', () => {
  expect(decodeDraggedIds(encodeDraggedIds(['a', 'b']))).toEqual(['a', 'b'])
})

test('ignores malformed payloads', () => {
  expect(decodeDraggedIds('nope')).toEqual([])
  expect(decodeDraggedIds('{"a":1}')).toEqual([])
  expect(decodeDraggedIds('["a",2]')).toEqual(['a'])
})

test('detects the drag kind', () => {
  expect(dragKindOf(['text/plain', dragTypes.notebook])).toBe('notebook')
  expect(dragKindOf([dragTypes.notes])).toBe('notes')
  expect(dragKindOf(['Files'])).toBeNull()
})

test('turns a dragged note into a Markdown link with the app scheme', () => {
  expect(noteLinksText([{ id: 'n1', title: 'Groceries' }])).toBe('[Groceries](calepin://note/n1)')
})

test('puts one link per line for several notes', () => {
  expect(
    noteLinksText([
      { id: 'n1', title: 'One' },
      { id: 'n2', title: 'Two' },
    ])
  ).toBe('[One](calepin://note/n1)\n[Two](calepin://note/n2)')
})

test('escapes the brackets of a title', () => {
  expect(noteLinksText([{ id: 'n1', title: 'A [draft]' }])).toBe('[A \\[draft\\]](calepin://note/n1)')
})

test('drops nothing for no notes', () => {
  expect(noteLinksText([])).toBe('')
})

test('gives a dragged notebook its name and id as plain text', () => {
  expect(notebookDragText('Work', 'nb1', 'notebook')).toBe('Work (notebook nb1)')
})

test('trims the name of a dragged notebook', () => {
  expect(notebookDragText('  Work  ', 'nb1', 'carnet')).toBe('Work (carnet nb1)')
})
