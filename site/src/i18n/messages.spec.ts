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

test('gives each feature its own icon, the same in both locales', () => {
  const icons = messages.fr.features.items.map((item) => item.icon)

  expect(new Set(icons).size).toBe(icons.length)
  expect(messages.en.features.items.map((item) => item.icon)).toEqual(icons)
})

test('gives every scene the same points and mockup lines in both locales', () => {
  for (const [name, scene] of Object.entries(messages.fr.scenes)) {
    const english = messages.en.scenes[name as keyof typeof messages.fr.scenes]
    expect(english.bullets, name).toHaveLength(scene.bullets.length)
    expect(JSON.stringify(Object.keys(english.mock)), name).toBe(JSON.stringify(Object.keys(scene.mock)))
  }
  expect(messages.en.mock.editor.lines).toHaveLength(messages.fr.mock.editor.lines.length)
  expect(messages.en.faq.items).toHaveLength(messages.fr.faq.items.length)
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
