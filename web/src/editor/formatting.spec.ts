import { expect, test } from 'vitest'
import { EditorState } from '@codemirror/state'
import { history, undo } from '@codemirror/commands'
import {
  convertList,
  insertAlert,
  insertLink,
  insertSnippet,
  setLineKind,
  toggleBold,
  toggleHighlight,
  toggleItalic,
} from './formatting'
import { listNumbering } from './lists'
import { run, show, stateOf } from './test_state'

test('bold wraps the selection and keeps it selected', () => {
  expect(run(toggleBold, 'a [word] b')).toBe('a **[word]** b')
})

test('bold on an empty selection places the cursor between markers', () => {
  expect(run(toggleBold, 'a |b')).toBe('a **|**b')
})

test('bold unwraps already bold text', () => {
  expect(run(toggleBold, 'a **[word]** b')).toBe('a [word] b')
})

test('italic and highlight use their own markers', () => {
  expect(run(toggleItalic, '[x]')).toBe('*[x]*')
  expect(run(toggleHighlight, '[x]')).toBe('<mark>[x]</mark>')
})

test('turns selected lines into a numbered list', () => {
  expect(run(setLineKind('ordered'), '[a\nb]')).toBe('1. a\n2. b|')
})

test('toggles a heading off', () => {
  expect(run(setLineKind('h2'), '## Ti|tle')).toBe('Title|')
})

test('turns a line into a task', () => {
  expect(run(setLineKind('task'), 'buy |milk')).toBe('- [ ] buy milk|')
})

test('wraps the selection in a link with the cursor on the URL', () => {
  expect(run(insertLink, 'see [docs]')).toBe('see [docs](|)')
  expect(run(insertLink, '|')).toBe('[|]()')
})

test('turns selected lines into an alert', () => {
  expect(run(insertAlert('tip'), '[a\nb]')).toBe('> [!TIP]\n> a\n> b|')
})

test('opens an empty alert on an empty line', () => {
  expect(run(insertAlert('note'), '|')).toBe('> [!NOTE]\n> |')
})

test('inserts a snippet with the cursor inside', () => {
  expect(run(insertSnippet('```\n\n```', 4), 'x|')).toBe('x```\n|\n```')
})

test('a lone cursor converts the whole list around it and stays in place', () => {
  expect(run(convertList('task'), '- a\n- b|c\n  - d\n\ntext')).toBe('- [ ] a\n- [ ] b|c\n  - [ ] d\n\ntext')
  expect(run(convertList('ordered'), '- |a\n- b')).toBe('1. |a\n2. b')
})

test('a whole list already of that kind becomes plain text', () => {
  expect(run(convertList('bullet'), '- a|\n- b')).toBe('a|\n\nb')
})

test('a selection converts its own lines only, all the same way', () => {
  expect(run(convertList('task'), '- a\n[- b\n- c]\n- d')).toBe('- a\n[- [ ] b\n- [ ] c]\n- d')
  expect(run(convertList('task'), '[one\n\ntwo]')).toBe('- [ ] [one\n\n- [ ] two]')
  expect(run(convertList('ordered'), '[1. a\n2. b]')).toBe('[a\nb]')
})

test('a selection converts a list quoted in an item and leaves the item alone', () => {
  const doc = '- a\n  - b\n[    > - x\n    > - y]'
  expect(run(convertList('ordered'), doc)).toBe('- a\n  - b\n[    > 1. x\n    > 2. y]')
})

test('a mixed selection becomes one kind instead of toggling line by line', () => {
  const doc = '- [x] a\n- b\nc'
  let result = EditorState.create({ doc, selection: { anchor: 0, head: doc.length } })
  convertList('task')({ state: result, dispatch: (transaction) => (result = transaction.state) })
  expect(result.doc.toString()).toBe('- [x] a\n- [ ] b\n- [ ] c')
})

test('out of a list, a lone cursor converts its line, even empty', () => {
  expect(run(convertList('task'), 'buy |milk\nnext')).toBe('- [ ] buy |milk\nnext')
  expect(run(convertList('bullet'), '- a\n\n|')).toBe('- a\n\n- |')
  expect(run(convertList('ordered'), '## Ti|tle')).toBe('1. Ti|tle')
})

test('one undo brings the list back', () => {
  const before = '- a|\n  - b\n- c'
  let state = stateOf(before, [history(), listNumbering])
  const dispatch = (transaction: { state: typeof state }) => (state = transaction.state)
  convertList('ordered')({ state, dispatch })
  expect(state.doc.toString()).toBe('1. a\n   1. b\n2. c')
  undo({ state, dispatch })
  expect(show(state)).toBe(before)
})

test('the line command behind the slash menu leaves the list above alone', () => {
  expect(run(setLineKind('task'), '- a\n|')).toBe('- a\n- [ ] |')
})
