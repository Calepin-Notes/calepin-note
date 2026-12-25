import { beforeEach, expect, test } from 'vitest'
import { LOCALE_STORAGE_KEY, localeFromAddress, readStoredLocale, writeStoredLocale } from './locale'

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

test('reads the language of the address and takes it out, keeping the rest', () => {
  expect(localeFromAddress('https://app.example.com/register?lang=fr&redirect=%2Fhelp#top')).toEqual({
    locale: 'fr',
    address: 'https://app.example.com/register?redirect=%2Fhelp#top',
  })
})

test('takes an unknown language out of the address without following it', () => {
  expect(localeFromAddress('https://app.example.com/?lang=de')).toEqual({
    locale: null,
    address: 'https://app.example.com/',
  })
})

test('leaves an address without a language alone', () => {
  expect(localeFromAddress('https://app.example.com/register')).toBeNull()
})
