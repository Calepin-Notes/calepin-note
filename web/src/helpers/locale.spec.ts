import { beforeEach, expect, test } from 'vitest'
import { LOCALE_STORAGE_KEY, readStoredLocale, writeStoredLocale } from './locale'

const storage = () => localStorage
const blocked = (): Storage => {
  throw new DOMException('denied', 'SecurityError')
}

beforeEach(() => localStorage.clear())

test('opens in English when no language was kept', () => {
  expect(readStoredLocale(storage)).toBe('en')
})

test('opens in the language kept on the device', () => {
  writeStoredLocale(storage, 'fr')

  expect(readStoredLocale(storage)).toBe('fr')
})

test('ignores a stored value that is not a language of the app', () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, 'de')

  expect(readStoredLocale(storage)).toBe('en')
})

test('works without storage', () => {
  expect(() => writeStoredLocale(blocked, 'fr')).not.toThrow()
  expect(readStoredLocale(blocked)).toBe('en')
})
