import { expect, test } from 'vitest'
import {
  insertAlert,
  insertLink,
  insertSnippet,
  setLineKind,
  toggleBold,
  toggleHighlight,
  toggleItalic,
} from './formatting'
import { run } from './test_state'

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
