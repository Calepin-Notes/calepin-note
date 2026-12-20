import { expect, test } from 'vitest'
import { colors, fontStacks } from '@calepin/shared/brand'
import { renderSiteTheme } from './brand_theme'

test('clears the default palette and declares the brand colors', () => {
  const css = renderSiteTheme()

  expect(css).toContain('--color-*: initial;')
  expect(css).toContain(`--color-coral: ${colors.coral};`)
})

test('declares the brand font stacks', () => {
  expect(renderSiteTheme()).toContain(`--font-display: ${fontStacks.display};`)
})
