import { expect, test } from 'vitest'
import { brand, darkColors, lightColors, themeColors } from '@calepin/shared/brand'
import { renderBrandTheme, renderHead } from './brand_plugin'

/** The part of the generated CSS after a marker, up to the next closing brace. */
function blockAfter(css: string, marker: string): string {
  const start = css.indexOf(marker)
  return css.slice(start, css.indexOf('}', start))
}

test('declares every light token in the Tailwind theme and clears the default palette', () => {
  const theme = blockAfter(renderBrandTheme(), '@theme {')
  expect(theme).toContain('--color-*: initial;')
  expect(
    Object.entries(lightColors).every(([token, hex]) => theme.includes(`--color-${token}: ${hex};`))
  ).toBe(true)
})

test('takes white from the brand file instead of a literal', () => {
  expect(renderBrandTheme()).not.toContain('#ffffff')
  expect(renderBrandTheme()).toContain(`--color-white: ${lightColors.white};`)
})

test('redefines every token for the dark theme attribute', () => {
  const dark = blockAfter(renderBrandTheme(), "[data-theme='dark'] {")
  expect(Object.entries(darkColors).every(([token, hex]) => dark.includes(`--color-${token}: ${hex};`))).toBe(
    true
  )
  expect(dark).toContain('color-scheme: dark;')
})

test('follows a dark system scheme until the app sets the theme attribute', () => {
  const css = renderBrandTheme()
  const fallback = blockAfter(css, ':root:not([data-theme]) {')
  expect(css).toContain('@media (prefers-color-scheme: dark)')
  expect(fallback).toContain(`--color-cream: ${darkColors.cream};`)
})

test('declares a Tailwind dark variant bound to the theme attribute', () => {
  expect(renderBrandTheme()).toContain(
    '@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));'
  )
})

test('injects the brand name in index.html', () => {
  expect(renderHead('<title>%BRAND_NAME%</title>')).toBe(`<title>${brand.name}</title>`)
})

test('injects the light and dark browser theme colors in index.html', () => {
  const html = renderHead('<a content="%THEME_COLOR%"></a><b content="%THEME_COLOR_DARK%"></b>')
  expect(html).toBe(`<a content="${themeColors.light.theme}"></a><b content="${themeColors.dark.theme}"></b>`)
})
