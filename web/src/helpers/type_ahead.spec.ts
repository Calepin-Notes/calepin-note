import { expect, test } from 'vitest'
import { isTypedCharacter, typeAheadIndex } from './type_ahead'

const names = ['Archive', 'Projets', 'École', 'Privé', 'Travail']

test('goes to the next name starting with a character, and back to the top', () => {
  expect(typeAheadIndex(names, 0, 'p')).toBe(1)
  expect(typeAheadIndex(names, 1, 'p')).toBe(3)
  expect(typeAheadIndex(names, 3, 'p')).toBe(1)
})

test('narrows down with more characters, staying on a name that still matches', () => {
  expect(typeAheadIndex(names, 1, 'pr')).toBe(1)
  expect(typeAheadIndex(names, 1, 'pri')).toBe(3)
})

test('goes through the names when one character is repeated', () => {
  expect(typeAheadIndex(names, 1, 'pp')).toBe(3)
  expect(typeAheadIndex(['Aaron', 'Abel'], 1, 'aa')).toBe(0)
})

test('ignores case and accents', () => {
  expect(typeAheadIndex(names, 0, 'E')).toBe(2)
  expect(typeAheadIndex(names, 0, 'éc')).toBe(2)
})

test('finds nothing without a match, a name or a character', () => {
  expect(typeAheadIndex(names, 0, 'z')).toBeNull()
  expect(typeAheadIndex(names, 0, 'px')).toBeNull()
  expect(typeAheadIndex(names, 0, '')).toBeNull()
  expect(typeAheadIndex([], 0, 'a')).toBeNull()
})

test('takes characters only, not named keys, spaces nor shortcuts', () => {
  expect(isTypedCharacter({ key: 'a' })).toBe(true)
  expect(isTypedCharacter({ key: 'É' })).toBe(true)
  expect(isTypedCharacter({ key: ' ' })).toBe(false)
  expect(isTypedCharacter({ key: 'Enter' })).toBe(false)
  expect(isTypedCharacter({ key: 'k', ctrlKey: true })).toBe(false)
  expect(isTypedCharacter({ key: 'k', metaKey: true })).toBe(false)
  expect(isTypedCharacter({ key: 'k', altKey: true })).toBe(false)
  expect(isTypedCharacter({ key: 'k', isComposing: true })).toBe(false)
})
