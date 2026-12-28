import { expect, test } from 'vitest'
import { noteAfterRemoval } from './next_note'

const ids = ['a', 'b', 'c', 'd']

test.each([
  ['the open note when it stays', ['b'], 'a', 'a'],
  ['the note below', ['b'], 'b', 'c'],
  ['the first note below that stays', ['b', 'c'], 'b', 'd'],
  ['the note above after the last one', ['d'], 'd', 'c'],
  ['the closest note above that stays', ['c', 'd'], 'd', 'b'],
  ['nothing when no note is left', ids, 'b', null],
  ['nothing when the open note is not in the list', ['z'], 'z', null],
  ['nothing when no note is open', ['a'], null, null],
])('opens %s', (_case, removed, openId, expected) => {
  expect(noteAfterRemoval(ids, new Set(removed), openId)).toBe(expected)
})
