import { expect, test } from 'vitest'
import { parseFlag, parseIdList, parseOptionalId, parseSortMode, preferenceKey } from './preferences'

test('parses the sort mode', () => {
  expect(parseSortMode('"title"')).toBe('title')
  expect(parseSortMode('"random"')).toBe('updated')
  expect(parseSortMode(null)).toBe('updated')
})

test('parses id lists, dropping invalid items', () => {
  expect(parseIdList('["a", 1, "b"]')).toEqual(['a', 'b'])
  expect(parseIdList('{bad')).toEqual([])
})

test('parses an optional id', () => {
  expect(parseOptionalId('"nb"')).toBe('nb')
  expect(parseOptionalId('null')).toBeNull()
  expect(parseOptionalId('42')).toBeNull()
})

test('scopes preference keys to the user', () => {
  expect(preferenceKey('u1', 'notes.sort')).toBe('notes.sort.u1')
  expect(preferenceKey(null, 'notes.sort')).toBe('notes.sort')
})

test('parses an on/off preference, falling back on anything else', () => {
  expect(parseFlag('false', true)).toBe(false)
  expect(parseFlag('true', false)).toBe(true)
  expect(parseFlag(null, true)).toBe(true)
  expect(parseFlag('"yes"', false)).toBe(false)
  expect(parseFlag('{bad', true)).toBe(true)
})
