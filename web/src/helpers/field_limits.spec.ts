import { expect, test } from 'vitest'
import { entityFieldLimits } from '@calepin/shared'
import { clampText, cleanNotebookName, fieldLimits, fitCopyTitle, limitNoteText } from './field_limits'

test('keeps a value within the limit as it is', () => {
  expect(clampText('Plan', 10)).toBe('Plan')
  expect(clampText('', 0)).toBe('')
})

test('cuts a value longer than the limit', () => {
  expect(clampText('abcdef', 4)).toBe('abcd')
})

test('never splits a surrogate pair', () => {
  expect(clampText('ab😀c', 3)).toBe('ab')
  expect(clampText('ab😀c', 4)).toBe('ab😀')
})

test('exposes the shared limits', () => {
  expect(fieldLimits).toBe(entityFieldLimits)
})

test('a copy title that fits is left alone', () => {
  expect(fitCopyTitle('Plan', (title) => `${title} (copy)`, 20)).toBe('Plan (copy)')
})

test('shortens the original title so that title and suffix fit', () => {
  const fitted = fitCopyTitle('x'.repeat(1000), (title) => `${title} (conflict on 08/12/2026)`)

  expect(fitted).toHaveLength(entityFieldLimits.title)
  expect(fitted.endsWith(' (conflict on 08/12/2026)')).toBe(true)
})

test('still fits when the suffix alone is longer than the limit', () => {
  expect(fitCopyTitle('Plan', (title) => `${title} (copy)`, 5)).toHaveLength(5)
})

test('a notebook name is trimmed and clamped', () => {
  expect(cleanNotebookName('  Work  ')).toBe('Work')
  expect(cleanNotebookName('a'.repeat(250))).toHaveLength(entityFieldLimits.notebookName)
  expect(cleanNotebookName(`${'a'.repeat(199)} b`)).toBe('a'.repeat(199))
})

test('clamps the title and body of note changes, leaving other fields', () => {
  const limited = limitNoteText({ title: 't'.repeat(1001), body: 'short', status: 'active' as const })

  expect(limited.title).toHaveLength(entityFieldLimits.title)
  expect(limited).toMatchObject({ body: 'short', status: 'active' })
  expect(limitNoteText({ body: 'b' })).toEqual({ body: 'b' })
})
