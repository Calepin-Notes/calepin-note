import { expect, test } from 'vitest'
import { isBlankNote, noteExcerpt } from './note_text'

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
