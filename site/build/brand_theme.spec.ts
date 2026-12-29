import { expect, test } from 'vitest'
import { colors, fontStacks, themeNames, themePalettes } from '@calepin/shared/brand'
import { themeSelectors } from '../src/themes'
import { renderSiteTheme } from './brand_theme'

test('clears the default palette and declares the brand colors', () => {
  const css = renderSiteTheme()

  expect(css).toContain('--color-*: initial;')
  expect(css).toContain(`--color-accent: ${colors.accent};`)
})

test('declares the brand font stacks', () => {
  expect(renderSiteTheme()).toContain(`--font-display: ${fontStacks.display};`)
})

test('redefines every color of each theme of the app, light and dark', () => {
  const css = renderSiteTheme()

  for (const theme of themeNames) {
    const start = css.indexOf(`${themeSelectors(theme).join(',\n')} {`)
    expect(start, theme).toBeGreaterThan(-1)
    const rule = css.slice(start, css.indexOf('}', start))
    for (const [token, value] of Object.entries(themePalettes[theme])) {
      expect(rule, theme).toContain(`--color-${token}: ${value};`)
    }
  }
})
