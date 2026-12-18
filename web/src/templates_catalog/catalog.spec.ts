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

test('every theme holds 3 to 5 entries', () => {
  for (const theme of catalogThemes) {
    const count = templateCatalog.en.filter((entry) => entry.theme === theme).length
    expect(count, theme).toBeGreaterThanOrEqual(3)
    expect(count, theme).toBeLessThanOrEqual(5)
  }
})

/** One entry per theme, rendered on 2026-12-18: the note's title, tags and status. */
const renderedSamples = [
  {
    key: 'meeting-notes',
    fr: { title: 'Réunion 2026-12-18 :', tags: ['réunion'] },
    en: { title: 'Meeting 2026-12-18:', tags: ['meeting'] },
    status: null,
  },
  {
    key: 'code-review',
    fr: { title: 'Revue :', tags: ['revue de code'] },
    en: { title: 'Review:', tags: ['code review'] },
    status: 'active',
  },
  {
    key: 'monthly-review',
    fr: { title: 'Bilan décembre 2026', tags: ['bilan'] },
    en: { title: 'Review December 2026', tags: ['review'] },
    status: null,
  },
  {
    key: 'lecture-notes',
    fr: { title: 'Cours 2026-12-18 :', tags: ['cours'] },
    en: { title: 'Lecture 2026-12-18:', tags: ['lecture'] },
    status: null,
  },
  {
    key: 'newsletter-issue',
    fr: { title: 'Newsletter décembre 2026', tags: ['newsletter'] },
    en: { title: 'Newsletter December 2026', tags: ['newsletter'] },
    status: 'active',
  },
  {
    key: 'workout-log',
    fr: { title: 'Séance 2026-12-18', tags: ['sport'] },
    en: { title: 'Workout 2026-12-18', tags: ['workout'] },
    status: null,
  },
  {
    key: 'mission-brief',
    fr: { title: 'Mission :', tags: ['mission'] },
    en: { title: 'Mission:', tags: ['mission'] },
    status: 'active',
  },
] as const

test('the samples cover every theme', () => {
  const themes = renderedSamples.map(
    (sample) => templateCatalog.en.find((entry) => entry.key === sample.key)?.theme
  )
  expect(themes.toSorted()).toEqual([...catalogThemes].toSorted())
})

describe.each(locales)('rendered samples in %s', (locale) => {
  test.each(renderedSamples)('$key gives the expected title, tags and status', (sample) => {
    const entry = templateCatalog[locale].find((candidate) => candidate.key === sample.key)

    const rendered = renderTemplate(entry?.body ?? '', {
      now: new Date('2026-12-18T10:00:00Z'),
      locale,
      timeZone: 'Europe/Paris',
    })

    expect(rendered.title.trim()).toBe(sample[locale].title)
    expect(rendered.tags).toEqual(sample[locale].tags)
    expect(rendered.status).toBe(sample.status)
    expect(rendered.notebook).toBeNull()
  })
})
