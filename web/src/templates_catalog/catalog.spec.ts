import { describe, expect, test } from 'vitest'
import {
  catalogKeyPattern,
  entityFieldLimits,
  locales,
  noteStatuses,
  parseTemplate,
  renderTemplate,
  type NoteStatus,
} from '@calepin/shared'
import { catalogThemes, templateCatalog } from './catalog'

const shape = (locale: 'fr' | 'en') => templateCatalog[locale].map((entry) => [entry.key, entry.theme])

test('French and English galleries have the same keys and themes, in the same order', () => {
  expect(shape('fr')).toEqual(shape('en'))
})

describe.each(locales)('gallery in %s', (locale) => {
  const entries = templateCatalog[locale]

  test('keys are unique and fit the catalog_key column', () => {
    const keys = entries.map((entry) => entry.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) {
      expect(key).toMatch(catalogKeyPattern)
      expect(key.length).toBeLessThanOrEqual(entityFieldLimits.catalogKey)
    }
  })

  test('every entry has a known theme, a title and a description', () => {
    for (const entry of entries) {
      expect(catalogThemes, entry.key).toContain(entry.theme)
      expect(entry.title.trim(), entry.key).not.toBe('')
      expect(entry.title.length, entry.key).toBeLessThanOrEqual(entityFieldLimits.title)
      expect(entry.description.trim(), entry.key).not.toBe('')
    }
  })

  test('no entry names a notebook', () => {
    for (const entry of entries) {
      expect(parseTemplate(entry.body).fields.notebook, entry.key).toBeNull()
      expect(entry.body, entry.key).not.toMatch(/^notebook:/m)
    }
  })

  test('every front matter status is a known status', () => {
    for (const entry of entries) {
      const written = /^status:\s*(\S+)/m.exec(entry.body)?.[1]
      if (written) expect(noteStatuses, entry.key).toContain(written as NoteStatus)
    }
  })

  test('every entry parses, has a title, leaves no token and renders without agent block', () => {
    for (const entry of entries) {
      expect(parseTemplate(entry.body).fields.title, entry.key).not.toBeNull()
      expect(entry.body, entry.key).not.toMatch(/%[A-Z]+%/)
      const rendered = renderTemplate(entry.body, { now: new Date('2026-12-18T10:00:00Z'), locale })
      expect(rendered.body, entry.key).not.toMatch(/<!--\s*agent:/i)
      expect(rendered.body.startsWith('---'), entry.key).toBe(false)
    }
  })
})
