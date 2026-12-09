import { expect, test } from 'vitest'
import { foldText, foldWithOffsets, sourceIndex } from './text_fold'

test('folds case, accents and every kind of white space', () => {
  expect(foldText('Été\tÀ CAFÉ\nİ')).toBe('ete a cafe i')
})

test('keeps the offsets implicit when no character changes length', () => {
  const text = 'Écrire Ça 😀 한'

  const folded = foldWithOffsets(text)

  expect(folded.folded).toBe('ecrire ca 😀 한')
  expect(folded.runs).toBeNull()
  expect(sourceIndex(folded, 3)).toBe(3)
  expect(sourceIndex(folded, 99)).toBe(text.length)
})

test('never folds a Hangul syllable into one of its letters', () => {
  expect(foldText('한')).toBe('한')
  expect(foldText('한').includes(foldText('하'))).toBe(false)
})

test('removes decomposed accents and maps indexes back to the original text', () => {
  const text = 'Café au lait'

  const folded = foldWithOffsets(text)

  expect(folded.folded).toBe('cafe au lait')
  expect(text.slice(sourceIndex(folded, 0), sourceIndex(folded, 4))).toBe('Café')
  expect(text.slice(sourceIndex(folded, 5), sourceIndex(folded, 7))).toBe('au')
})

test('drops stray marks at the start of a text', () => {
  expect(foldText('́abc')).toBe('abc')
})

test('folds an empty text to an empty one', () => {
  expect(foldWithOffsets('')).toEqual({ folded: '', runs: null, sourceLength: 0 })
})

test('folds a run of white space into one space, as the search query does', () => {
  expect(foldText('launch  \n\tparty')).toBe('launch party')
})

test('maps indexes after a collapsed run of white space back to the original text', () => {
  const text = 'one  \n two three'

  const folded = foldWithOffsets(text)

  expect(folded.folded).toBe('one two three')
  expect(text.slice(sourceIndex(folded, 4), sourceIndex(folded, 7))).toBe('two')
  expect(text.slice(sourceIndex(folded, 8), sourceIndex(folded, 13))).toBe('three')
  expect(sourceIndex(folded, 3)).toBe(3)
})

test('maps indexes when accents and runs of white space both shorten the text', () => {
  const text = 'Cafe\u0301\n\nmenu  du jour'

  const folded = foldWithOffsets(text)

  expect(folded.folded).toBe('cafe menu du jour')
  expect(text.slice(sourceIndex(folded, 0), sourceIndex(folded, 4))).toBe('Cafe\u0301')
  expect(text.slice(sourceIndex(folded, 5), sourceIndex(folded, 9))).toBe('menu')
  expect(text.slice(sourceIndex(folded, 13), sourceIndex(folded, 17))).toBe('jour')
})
