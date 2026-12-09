import { expect, test } from 'vitest'
import { isBlankNote, noteExcerpt, plainTextLine, stripInlineMarkup } from './note_text'

test('takes the first meaningful line without markup', () => {
  expect(noteExcerpt('\n\n# Title\nmore')).toBe('Title')
  expect(noteExcerpt('```\ncode')).toBe('code')
  expect(noteExcerpt('- [x] **Done** with [link](https://x.test)')).toBe('Done with link')
})

test('returns an empty string for an empty body', () => {
  expect(noteExcerpt('')).toBe('')
  expect(noteExcerpt('  \n ')).toBe('')
})

test('truncates long lines', () => {
  const excerpt = noteExcerpt('a'.repeat(300), 10)
  expect(excerpt).toHaveLength(10)
  expect(excerpt.endsWith('…')).toBe(true)
})

test('detects blank notes', () => {
  expect(isBlankNote({ title: ' ', body: '\n' })).toBe(true)
  expect(isBlankNote({ title: 'A', body: '' })).toBe(false)
  expect(isBlankNote({ title: '', body: 'x' })).toBe(false)
})

test('keeps an underscore inside a word while dropping emphasis ones', () => {
  expect(stripInlineMarkup('_snake_case_ and __bold__')).toBe('snake_case and bold')
})

test('reduces links and images to their text', () => {
  expect(stripInlineMarkup('![logo](a.png) [**docs**](https://x.test/a_b)')).toBe('logo docs')
})

test('gives a whole body as one line of plain text', () => {
  expect(plainTextLine('# Title\n\n```ts\nconst a = 1\n```\n> quote\n1. item  two')).toBe(
    'Title const a = 1 quote item two'
  )
})

test('gives an empty line for a blank body', () => {
  expect(plainTextLine(' \n\n')).toBe('')
})
