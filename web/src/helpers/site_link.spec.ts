import { expect, test } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { siteHref } from './site_link'

test('leads to the site of the brand file, in the language asked', () => {
  expect(siteHref('en')).toBe(`https://${brand.domain}/`)
  expect(siteHref('fr')).toBe(`https://${brand.domain}/fr/`)
})
