import { describe, expect, test } from 'vitest'
import { compareAppVersions, isAppVersion, locales } from '@calepin/shared'
import { whatsNewReleases } from './releases'

test('lists the releases newest first, each once', () => {
  const versions = whatsNewReleases.map(({ version }) => version)

  expect(versions.length).toBeGreaterThan(0)
  expect(versions).toEqual([...new Set(versions)].sort((left, right) => compareAppVersions(right, left)))
})

describe.each(whatsNewReleases.map((release) => [release.version, release] as const))('%s', (_, release) => {
  test('has a version and a day', () => {
    expect(isAppVersion(release.version)).toBe(true)
    expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(new Date(release.date).toISOString().slice(0, 10)).toBe(release.date)
  })

  test('has the same two to five short points in every language', () => {
    for (const locale of locales) {
      expect(release.items[locale]).toHaveLength(release.items.en.length)
      expect(release.items[locale].every((item) => item.trim() !== '' && item.length <= 160)).toBe(true)
    }
    expect(release.items.en.length).toBeGreaterThanOrEqual(2)
    expect(release.items.en.length).toBeLessThanOrEqual(5)
  })
})
