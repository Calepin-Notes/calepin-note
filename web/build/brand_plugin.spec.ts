import { expect, test } from 'vitest'
import {
  brand,
  codePalettes,
  darkColors,
  lightColors,
  themeColors,
  themeNames,
  themePalettes,
} from '@calepin/shared/brand'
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

test('takes the surface color from the brand file instead of a literal', () => {
  expect(renderBrandTheme()).not.toContain('#ffffff')
  expect(renderBrandTheme()).toContain(`--color-surface: ${lightColors.surface};`)
})

// The light theme too: an element can preview it inside a dark page.
test.each(themeNames)('redefines every token for the %s theme attribute', (theme) => {
  const block = blockAfter(renderBrandTheme(), `[data-theme='${theme}'] {`)
  expect(
    Object.entries(themePalettes[theme]).every(([token, hex]) => block.includes(`--color-${token}: ${hex};`))
  ).toBe(true)
})

test('gives each theme its color scheme', () => {
  const css = renderBrandTheme()
  expect(blockAfter(css, "[data-theme='dark'] {")).toContain('color-scheme: dark;')
  expect(blockAfter(css, "[data-theme='graphite-dark'] {")).toContain('color-scheme: dark;')
  expect(blockAfter(css, "[data-theme='graphite-light'] {")).toContain('color-scheme: light;')
  expect(blockAfter(css, "[data-theme='light'] {")).toContain('color-scheme: light;')
  expect(blockAfter(css, "[data-theme='nord-dark'] {")).toContain('color-scheme: dark;')
})

test('declares the density tokens in the Tailwind theme', () => {
  const theme = blockAfter(renderBrandTheme(), '@theme {')
  expect(theme).toContain('--text-sm: 0.875rem;')
  expect(theme).toContain('--radius-control: 7px;')
})

test('follows a dark system scheme until the app sets the theme attribute', () => {
  const css = renderBrandTheme()
  const fallback = blockAfter(css, ':root:not([data-theme]) {')
  expect(css).toContain('@media (prefers-color-scheme: dark)')
  expect(fallback).toContain(`--color-page: ${darkColors.page};`)
})

test('puts a `.print-light` element back to the light theme on paper only', () => {
  const css = renderBrandTheme()
  const print = blockAfter(css, '@media print {')
  expect(print).toContain('.print-light {')
  expect(print).toContain(`--color-code-keyword: ${codePalettes.light.keyword};`)
  expect(print).toContain('color-scheme: light;')
  expect(css.split('.print-light')).toHaveLength(2)
})

test('declares a Tailwind dark variant bound to every dark theme', () => {
  const selectors = [
    'dark',
    'graphite-dark',
    'nord-dark',
    'solarized-dark',
    'catppuccin-dark',
    'gruvbox-dark',
  ]
    .flatMap((theme) => [`[data-theme=${theme}]`, `[data-theme=${theme}] *`])
    .join(', ')

  expect(renderBrandTheme()).toContain(`@custom-variant dark (&:where(${selectors}));`)
})

test('injects the brand name in index.html', () => {
  expect(renderHead('<title>%BRAND_NAME%</title>')).toBe(`<title>${brand.name}</title>`)
})

test('injects the light and dark browser theme colors in index.html', () => {
  const html = renderHead('<a content="%THEME_COLOR%"></a><b content="%THEME_COLOR_DARK%"></b>')
  expect(html).toBe(`<a content="${themeColors.light.theme}"></a><b content="${themeColors.dark.theme}"></b>`)
})
