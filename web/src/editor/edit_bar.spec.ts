import { expect, test } from 'vitest'
import { history } from '@codemirror/commands'
import { EditorView } from '@codemirror/view'
import { editBarCommands, editBarKeys } from './edit_bar'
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
