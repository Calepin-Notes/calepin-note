import { afterEach, expect, test, vi } from 'vitest'
import { createSequenceMatcher, recordChord, resolveSequence, sequenceTimeout } from './key_sequences'

const entries = [
  { chords: ['g', 'n'], value: 'new' },
  { chords: ['g', 't'], value: 'trash' },
  { chords: ['mod+k'], value: 'palette' },
]

afterEach(() => vi.useRealTimers())

test('resolves a complete, partial or unknown sequence', () => {
  expect(resolveSequence(['mod+k'], entries)).toEqual({ kind: 'match', value: 'palette' })
  expect(resolveSequence(['g'], entries)).toEqual({ kind: 'pending' })
  expect(resolveSequence(['x'], entries)).toEqual({ kind: 'none' })
})

test('prefers a complete binding over a longer one starting the same way', () => {
  const overlapping = [...entries, { chords: ['g'], value: 'go' }]
  expect(resolveSequence(['g'], overlapping)).toEqual({ kind: 'match', value: 'go' })
})

test('matches a sequence pressed within the delay', () => {
  vi.useFakeTimers()
  const matcher = createSequenceMatcher()

  expect(matcher.press('g', entries).kind).toBe('pending')
  vi.advanceTimersByTime(sequenceTimeout - 100)

  expect(matcher.press('n', entries)).toEqual({ kind: 'match', value: 'new' })
})

test('forgets the first key after the delay', () => {
  vi.useFakeTimers()
  const matcher = createSequenceMatcher()

  matcher.press('g', entries)
  vi.advanceTimersByTime(sequenceTimeout + 1)

  expect(matcher.press('n', entries)).toEqual({ kind: 'none' })
})

test('tries a key that breaks a sequence on its own', () => {
  const matcher = createSequenceMatcher()
  matcher.press('g', entries)
  expect(matcher.press('mod+k', entries)).toEqual({ kind: 'match', value: 'palette' })
})

test('starts over after a match and after a reset', () => {
  const matcher = createSequenceMatcher()
  matcher.press('g', entries)
  matcher.press('n', entries)
  expect(matcher.press('n', entries).kind).toBe('none')

  matcher.press('g', entries)
  matcher.reset()
  expect(matcher.press('t', entries).kind).toBe('none')
})

test('records up to maxChords chords, starting over after a pause or a full sequence', () => {
  expect(recordChord([], 'mod+k', 0)).toEqual(['mod+k'])
  expect(recordChord(['mod+k'], 'mod+s', 200)).toEqual(['mod+k', 'mod+s'])
  expect(recordChord(['mod+k'], 'mod+s', sequenceTimeout + 1)).toEqual(['mod+s'])
  expect(recordChord(['g', 'n'], 'x', 10)).toEqual(['x'])
})
