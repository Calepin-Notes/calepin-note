import { expect, test } from 'vitest'
import { brand, colors } from '@calepin/shared/brand'
import { renderBrandTheme, renderHead } from './brand_plugin'

test('declares every brand color in the Tailwind theme and clears the default palette', () => {
  const css = renderBrandTheme()
  expect(css).toContain('--color-*: initial;')
  Object.entries(colors).forEach(([token, hex]) => expect(css).toContain(`--color-${token}: ${hex};`))
})

test('injects the brand name in index.html', () => {
  expect(renderHead('<title>%BRAND_NAME%</title>')).toBe(`<title>${brand.name}</title>`)
})
