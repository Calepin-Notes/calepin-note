import { expect, test } from 'vitest'
import {
  containsPhrase,
  firstMatchIndex,
  foldKeepingOffsets,
  highlightSegments,
  matchSnippet,
} from './search_text'

test('folds case, accents and spaces without changing the length', () => {
  const text = 'Été\tÀ CAFÉ İ 😀'

  const folded = foldKeepingOffsets(text)

  expect(folded).toBe('ete a cafe i 😀')
  expect(folded).toHaveLength(text.length)
})

test('finds a phrase whatever its case, accents or line breaks', () => {
  expect(containsPhrase(foldKeepingOffsets('The Weekly\nRéunion'), 'weekly reunion')).toBe(true)
})

test('an empty phrase matches nothing', () => {
  expect(containsPhrase('anything', '  ')).toBe(false)
})

test('gives the earliest offset among the terms, or -1', () => {
  const folded = foldKeepingOffsets('alpha beta gamma')

  expect(firstMatchIndex(folded, ['gamma', 'beta'])).toBe(6)
  expect(firstMatchIndex(folded, ['delta'])).toBe(-1)
})

test('cuts a snippet around the first match on word boundaries', () => {
  const body = `${'word '.repeat(30)}the needle here\nand ${'more '.repeat(40)}`

  const snippet = matchSnippet(body, foldKeepingOffsets(body), ['needle'], 20)

  expect(snippet).toMatch(/^…word .*the needle here and more/)
  expect(snippet?.endsWith('…')).toBe(true)
})

test('keeps the start of a short body without an ellipsis', () => {
  expect(matchSnippet('A needle', foldKeepingOffsets('A needle'), ['needle'])).toBe('A needle')
})

test('gives no snippet when the body holds no term', () => {
  expect(matchSnippet('plain', 'plain', ['other'])).toBeNull()
})

test('marks every match, accents ignored, merging overlaps', () => {
  expect(highlightSegments('Café and cafeteria', ['cafe', 'feter'])).toEqual([
    { text: 'Café', match: true },
    { text: ' and ', match: false },
    { text: 'cafeteria'.slice(0, 7), match: true },
    { text: 'ia', match: false },
  ])
})

test('returns the whole text as one plain part without terms', () => {
  expect(highlightSegments('Hello', [])).toEqual([{ text: 'Hello', match: false }])
})

test('returns no part for an empty text', () => {
  expect(highlightSegments('', ['a'])).toEqual([])
})
