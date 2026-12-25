import { expect, test, vi } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { locales } from '@calepin/shared'
import {
  documentKey,
  fillPlaceholders,
  isLegalPage,
  legalPages,
  legalPath,
  loadLegalDocument,
  type LegalLoaders,
} from './documents'

test('knows the three legal pages and nothing else', () => {
  expect(legalPages).toEqual(['terms', 'privacy', 'notice'])
  expect(isLegalPage('privacy')).toBe(true)
  expect(isLegalPage('cookies')).toBe(false)
  expect(isLegalPage(undefined)).toBe(false)
})

test('builds the path of a legal page', () => {
  expect(legalPath('notice')).toBe('/legal/notice')
})

test('fills the name and the domain from the brand file', () => {
  expect(fillPlaceholders('{{name}} on {{ domain }}')).toBe(`${brand.name} on ${brand.appDomain}`)
})

test('leaves an unknown placeholder as written', () => {
  expect(fillPlaceholders('Contact: {{email}}')).toBe('Contact: {{email}}')
})

test('loads the page in the asked language', async () => {
  const loaders: LegalLoaders = {
    [documentKey('terms', 'fr')]: async () => '# Conditions {{name}}',
    [documentKey('terms', 'en')]: async () => '# Terms',
  }

  const document = await loadLegalDocument('terms', 'fr', loaders)

  expect(document).toEqual({ source: `# Conditions ${brand.name}`, locale: 'fr' })
})

test('falls back to the other language when the asked one is missing', async () => {
  const loaders: LegalLoaders = { [documentKey('privacy', 'en')]: async () => '# Privacy' }

  const document = await loadLegalDocument('privacy', 'fr', loaders)

  expect(document).toEqual({ source: '# Privacy', locale: 'en' })
})

test('an unsupported language reads the default one', async () => {
  const loaders: LegalLoaders = {
    [documentKey('notice', 'fr')]: async () => '# Mentions',
    [documentKey('notice', 'en')]: async () => '# Notice',
  }

  const document = await loadLegalDocument('notice', 'de', loaders)

  expect(document?.locale).toBe('en')
})

test('an unknown page loads nothing', async () => {
  const load = vi.fn(async () => '# Cookies')

  const document = await loadLegalDocument('cookies', 'en', { './en/cookies.md': load })

  expect(document).toBeNull()
  expect(load).not.toHaveBeenCalled()
})

test('a page missing in every language is unknown', async () => {
  expect(await loadLegalDocument('terms', 'en', {})).toBeNull()
})

test('every page is bundled in both languages and starts with its title', async () => {
  const documents = await Promise.all(
    legalPages.flatMap((page) =>
      locales.map(async (locale) => ({ locale, document: await loadLegalDocument(page, locale) }))
    )
  )

  expect(documents.every(({ locale, document }) => document?.locale === locale)).toBe(true)
  expect(documents.every(({ document }) => document?.source.startsWith('# '))).toBe(true)
})

test('no file writes the product name or domain itself', () => {
  const files = import.meta.glob<string>('./*/*.md', { query: '?raw', import: 'default', eager: true })

  expect(Object.keys(files)).toHaveLength(legalPages.length * locales.length)
  expect(Object.values(files).some((raw) => raw.includes(brand.name) || raw.includes(brand.domain))).toBe(
    false
  )
})

test('the terms and the privacy policy keep no placeholder to complete', async () => {
  const pages = ['terms', 'privacy'] as const
  const documents = await Promise.all(
    pages.flatMap((page) => locales.map((locale) => loadLegalDocument(page, locale)))
  )

  const sources = documents.map((document) => document?.source ?? '')

  expect(sources.filter((source) => source === '')).toEqual([])
  expect(sources.filter((source) => /à compléter|to be completed/.test(source))).toEqual([])
})

test('the legal notice gives the publisher and the same contact in both languages', async () => {
  const documents = await Promise.all(locales.map((locale) => loadLegalDocument('notice', locale)))

  const publishers = documents.map((document) => document?.source.split(/^## /m)[1] ?? '')
  const contacts = publishers.map((section) => section.match(/\(mailto:([^)]+)\)/)?.[1])

  expect(publishers.filter((section) => /à compléter|to be completed/.test(section))).toEqual([])
  expect(contacts[0]).toMatch(/^\S+@\S+$/)
  expect(new Set(contacts).size).toBe(1)
})
