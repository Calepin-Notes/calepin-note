import { expect, test } from 'vitest'
import { parseSearchQuery } from '@calepin/shared'
import { searchPatterns } from './search_index'
import { containsPhrase, firstMatchIndex, highlightSegments, matchSnippet } from './search_text'
import type { SearchPattern } from './text_search'
import { foldText, foldWithOffsets } from './text_fold'

const word = (text: string): SearchPattern => ({ text, mode: 'word' })
const phrase = (text: string): SearchPattern => ({ text, mode: 'text' })

test('finds a phrase whatever its case, accents or line breaks', () => {
  expect(containsPhrase(foldText('The Weekly\nRéunion'), 'weekly reunion')).toBe(true)
})

test('finds a phrase across a run of white space', () => {
  expect(containsPhrase(foldText('launch  \nparty'), 'launch party')).toBe(true)
})

test('an empty phrase matches nothing', () => {
  expect(containsPhrase('anything', '  ')).toBe(false)
})

test('gives the earliest offset among the patterns, or -1', () => {
  const folded = foldWithOffsets('alpha beta gamma')

  expect(firstMatchIndex(folded, [word('gamma'), word('beta')])).toBe(6)
  expect(firstMatchIndex(folded, [word('delta')])).toBe(-1)
})

test('anchors on the first whole-word match, not on the word inside another', () => {
  expect(firstMatchIndex(foldWithOffsets('concat then cat'), [word('cat')])).toBe(12)
})

test('cuts a snippet around the first match on word boundaries', () => {
  const body = `${'word '.repeat(30)}the needle here\nand ${'more '.repeat(40)}`

  const snippet = matchSnippet(body, [word('needle')], 20)

  expect(snippet).toMatch(/^…word .*the needle here and more/)
  expect(snippet?.endsWith('…')).toBe(true)
})

test('keeps the start of a short body without an ellipsis', () => {
  expect(matchSnippet('A needle', [word('needle')])).toBe('A needle')
})

test('gives no snippet when the body holds no term', () => {
  expect(matchSnippet('plain', [word('other')])).toBeNull()
})

test('gives no snippet when the term only appears inside a word', () => {
  expect(matchSnippet('concatenate', [word('cat')])).toBeNull()
})

test('shows the snippet without Markdown markup', () => {
  const body = '# Plan\n\n- **Launch** the [site](https://example.test/launch-page) `now`'

  expect(matchSnippet(body, [word('launch')])).toBe('Plan Launch the site now')
})

test('never lets a link address eat the snippet window', () => {
  const body = `[docs](https://example.test/${'x'.repeat(200)}) then the needle`

  expect(matchSnippet(body, [word('needle')], 20)).toBe('docs then the needle')
})

test('marks every match, accents ignored, merging overlaps', () => {
  expect(highlightSegments('Café and cafeteria', [word('cafe'), phrase('cafet')])).toEqual([
    { text: 'Café', match: true },
    { text: ' and ', match: false },
    { text: 'cafet', match: true },
    { text: 'eria', match: false },
  ])
})

test('marks a complete word only where it is a whole word', () => {
  expect(highlightSegments('concat cat', [word('cat')])).toEqual([
    { text: 'concat ', match: false },
    { text: 'cat', match: true },
  ])
})

test('marks only the c of "c#", not every c of the text', () => {
  const patterns = parseSearchQuery('c# ').terms.flatMap(searchPatterns)

  expect(highlightSegments('c# and code', patterns)).toEqual([
    { text: 'c', match: true },
    { text: '# and code', match: false },
  ])
})

test('marks the word being typed at the start of words', () => {
  expect(highlightSegments('relaunch launches', [{ text: 'laun', mode: 'prefix' }])).toEqual([
    { text: 'relaunch ', match: false },
    { text: 'laun', match: true },
    { text: 'ches', match: false },
  ])
})

test('returns the whole text as one plain part without terms', () => {
  expect(highlightSegments('Hello', [])).toEqual([{ text: 'Hello', match: false }])
})

test('returns no part for an empty text', () => {
  expect(highlightSegments('', [word('a')])).toEqual([])
})

test('gives the offset in the original text when folding shortened it', () => {
  const body = 'Café menu: croissant'

  expect(matchSnippet(body, [word('menu')])).toBe(body)
  expect(firstMatchIndex(foldWithOffsets(body), [word('menu')])).toBe(body.indexOf('menu'))
})

test('highlights a phrase across a line break, as it matched', () => {
  expect(highlightSegments('a weekly\nreunion', [phrase('weekly reunion')])).toEqual([
    { text: 'a ', match: false },
    { text: 'weekly\nreunion', match: true },
  ])
})

test('never highlights a Hangul syllable for a shorter one', () => {
  expect(highlightSegments('한', [phrase('하')])).toEqual([{ text: '한', match: false }])
})
