import { describe, expect, test } from 'vitest'
import { fuzzyFilter, fuzzyMatch } from './fuzzy'

describe('fuzzyMatch', () => {
  test('matches characters in order and reports their positions', () => {
    expect(fuzzyMatch('nn', 'New note')?.positions).toEqual([0, 4])
  })

  test('returns null when a character is missing or out of order', () => {
    expect(fuzzyMatch('xyz', 'New note')).toBeNull()
    expect(fuzzyMatch('en', 'ne')).toBeNull()
  })

  test('ignores case, accents and spaces in the query', () => {
    expect(fuzzyMatch('ECR c', 'écrire ça')).not.toBeNull()
  })

  test('gives positions in the original text after an emoji or a decomposed accent', () => {
    const text = '😀 Cafe\u0301 bar'

    const positions = fuzzyMatch('eb', text)?.positions ?? []

    expect(positions.map((index) => text.charAt(index))).toEqual(['e', 'b'])
  })

  test('matches everything with an empty query', () => {
    expect(fuzzyMatch('  ', 'anything')).toEqual({ score: 0, positions: [] })
  })

  test('scores word starts and runs above scattered characters', () => {
    const wordStarts = fuzzyMatch('nn', 'New note')?.score ?? 0
    const scattered = fuzzyMatch('nn', 'Annotations')?.score ?? 0
    expect(wordStarts).toBeGreaterThan(scattered)
  })
})

describe('fuzzyFilter', () => {
  test('keeps matching items, best first', () => {
    const items = ['Annotations', 'Settings', 'New note']
    expect(fuzzyFilter(items, 'nn', (item) => item)).toEqual(['New note', 'Annotations'])
  })

  test('returns every item in order for an empty query', () => {
    expect(fuzzyFilter(['b', 'a'], '', (item) => item)).toEqual(['b', 'a'])
  })

  test('returns an empty list when nothing matches', () => {
    expect(fuzzyFilter(['a'], 'z', (item) => item)).toEqual([])
  })
})
