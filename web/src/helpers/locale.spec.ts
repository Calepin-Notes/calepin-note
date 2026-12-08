import { expect, test } from 'vitest'
import { pickLocale } from './locale'

test('picks the first supported language', () => {
  expect(pickLocale(['de-DE', 'fr-FR', 'en'])).toBe('fr')
})

test('falls back to the default locale', () => {
  expect(pickLocale(['de', 'it'])).toBe('en')
  expect(pickLocale([])).toBe('en')
})
