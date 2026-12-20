import { expect, test } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { format, messages } from './messages'

/** Every text of a locale, flattened. */
function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(texts)
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts)
  return []
}

test('gives both locales the same number of features and first-launch steps', () => {
  expect(messages.en.features.items).toHaveLength(messages.fr.features.items.length)
  expect(messages.en.desktop.firstLaunch).toHaveLength(messages.fr.desktop.firstLaunch.length)
})

test('never writes the product name: it comes from the brand file', () => {
  for (const locale of ['fr', 'en'] as const) {
    for (const text of texts(messages[locale])) expect(text).not.toContain(brand.shortName)
  }
})

test('format puts the product name in place of {name}', () => {
  expect(format('{name}: notes', { name: 'Brand', desktopMinimumSystemVersion: '12.0' })).toBe('Brand: notes')
})

test('format writes the oldest macOS without a trailing .0', () => {
  const brand = { name: 'Brand', desktopMinimumSystemVersion: '12.0' }

  expect(format('macOS {macos}', brand)).toBe('macOS 12')
  expect(format('macOS {macos}', { ...brand, desktopMinimumSystemVersion: '13.5' })).toBe('macOS 13.5')
})
