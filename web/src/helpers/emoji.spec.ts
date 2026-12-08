import { expect, test } from 'vitest'
import { searchEmoji, type EmojiEntry } from './emoji'

const entries: EmojiEntry[] = [
  { emoji: '😀', names: ['grinning'], tags: ['smile', 'happy'] },
  { emoji: '😄', names: ['smile'], tags: ['happy', 'joy'] },
  { emoji: '😸', names: ['smile_cat'], tags: [] },
  { emoji: '🐱', names: ['cat'], tags: ['pet'] },
]

test('needs at least two characters', () => {
  expect(searchEmoji(entries, 's')).toEqual([])
})

test('ranks name prefixes, then tags, then substrings', () => {
  expect(searchEmoji(entries, 'sm')).toEqual([
    { emoji: '😄', name: 'smile' },
    { emoji: '😸', name: 'smile_cat' },
    { emoji: '😀', name: 'grinning' },
  ])
  expect(searchEmoji(entries, 'ca').map(({ emoji }) => emoji)).toEqual(['🐱', '😸'])
})

test('ignores case and honours the limit', () => {
  expect(searchEmoji(entries, 'HA', 1)).toEqual([{ emoji: '😄', name: 'smile' }])
})

test('returns nothing without a match', () => {
  expect(searchEmoji(entries, 'zz')).toEqual([])
})
