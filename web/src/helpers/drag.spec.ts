import { expect, test } from 'vitest'
import {
  decodeDraggedIds,
  dragKindOf,
  dragTypes,
  encodeDraggedIds,
  noteDragText,
  noteLinksText,
  noteMarkdownText,
  notebookDragText,
} from './drag'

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

test('turns a dragged note into its title heading and body', () => {
  expect(noteMarkdownText([{ id: 'n1', title: 'Session', body: 'Run the tests.\n' }])).toBe(
    '# Session\n\nRun the tests.'
  )
})

test('separates several dragged notes with a rule', () => {
  expect(
    noteMarkdownText([
      { id: 'n1', title: 'One', body: 'First' },
      { id: 'n2', title: 'Two', body: 'Second' },
    ])
  ).toBe('# One\n\nFirst\n\n---\n\n# Two\n\nSecond')
})

test('keeps only the heading of an empty note', () => {
  expect(noteMarkdownText([{ id: 'n1', title: 'Empty', body: '  ' }])).toBe('# Empty')
})

test('gives no Markdown while a body is unread', () => {
  expect(
    noteMarkdownText([
      { id: 'n1', title: 'One', body: 'x' },
      { id: 'n2', title: 'Two' },
    ])
  ).toBeNull()
  expect(noteMarkdownText([])).toBeNull()
})

test('drops the Markdown with content asked and the bodies read', () => {
  expect(noteDragText([{ id: 'n1', title: 'One', body: 'x' }], true)).toBe('# One\n\nx')
})

test('drops the links without content asked', () => {
  expect(noteDragText([{ id: 'n1', title: 'One', body: 'x' }], false)).toBe('[One](calepin://note/n1)')
})

test('falls back to the links while a body is unread', () => {
  expect(noteDragText([{ id: 'n1', title: 'One' }], true)).toBe('[One](calepin://note/n1)')
})
