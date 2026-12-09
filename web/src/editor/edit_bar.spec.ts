import { expect, test } from 'vitest'
import { history } from '@codemirror/commands'
import { EditorView } from '@codemirror/view'
import { editBarCommands, editBarKeys } from './edit_bar'
import { formatKeys } from './format_actions'
import { stateOf, show } from './test_state'

/** Runs an edit bar button on a document (`|` cursor, `[`…`]` selection) in a real view. */
function press(key: keyof typeof editBarCommands, marked: string): string {
  const view = new EditorView({ state: stateOf(marked, [history()]) })
  editBarCommands[key](view)
  const result = show(view.state)
  view.destroy()
  return result
}

test('has a command for every button', () => {
  expect(editBarKeys.every((key) => typeof editBarCommands[key] === 'function')).toBe(true)
})

test('bold and italic wrap the selection', () => {
  expect(press('bold', '[word]')).toBe('**[word]**')
  expect(press('italic', '[word]')).toBe('*[word]*')
})

test('offers every action of the selection toolbar', () => {
  expect(editBarKeys).toEqual(expect.arrayContaining([...formatKeys]))
})

test('inline code wraps the selection in backticks', () => {
  expect(press('code', '[word]')).toBe('`[word]`')
})

test('headings, lists and tasks change the kind of the line', () => {
  expect(press('h1', 'Title|')).toBe('# Title|')
  expect(press('h3', 'Title|')).toBe('### Title|')
  expect(press('bullet', 'item|')).toBe('- item|')
  expect(press('ordered', 'item|')).toBe('1. item|')
  expect(press('task', 'item|')).toBe('- [ ] item|')
})

test('the alert button inserts a note alert', () => {
  expect(press('alert', '|')).toContain('> [!NOTE]')
})

test('highlight wraps the selection in a mark tag', () => {
  expect(press('highlight', '[word]')).toBe('<mark>[word]</mark>')
})

test('link wraps the selection and puts the cursor where the URL goes', () => {
  expect(press('link', '[site]')).toBe('[site](|)')
})

test('indent and outdent move a list item like Tab and Shift+Tab', () => {
  expect(press('indent', '- item|')).toMatch(/^\s+- item\|$/)
  expect(press('outdent', '  - item|')).toBe('- item|')
})

test('undo reverts the last edit and redo brings it back', () => {
  const view = new EditorView({ state: stateOf('|', [history()]) })
  view.dispatch({ changes: { from: 0, insert: 'typed' }, userEvent: 'input.type' })

  editBarCommands.undo(view)
  expect(view.state.doc.toString()).toBe('')
  editBarCommands.redo(view)
  expect(view.state.doc.toString()).toBe('typed')
  view.destroy()
})
