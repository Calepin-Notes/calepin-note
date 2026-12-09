import { describe, expect, test } from 'vitest'
import {
  brand,
  brandCssVariables,
  colors,
  darkColors,
  lightColors,
  pastelTokens,
  themeColors,
  themeCssVariables,
  themeNames,
  themePalettes,
  type ThemePalette,
} from './brand.js'
import { contrastRatio } from './helpers/contrast.js'

describe('brand', () => {
  test('exposes a name and a tagline for every locale', () => {
    expect(brand.name.length).toBeGreaterThan(0)
    expect(brand.tagline.fr.length).toBeGreaterThan(0)
    expect(brand.tagline.en.length).toBeGreaterThan(0)
  })

  test('declares every color of every theme as a 6-digit hex value', () => {
    const values = [...Object.values(colors), ...Object.values(lightColors), ...Object.values(darkColors)]
    expect(values.every((value) => /^#[0-9A-F]{6}$/.test(value))).toBe(true)
  })

  test('defines the same tokens in both themes, brand colors included', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort())
    expect(Object.keys(colors).every((token) => token in darkColors)).toBe(true)
  })

  test('keeps the brand colors as the light theme', () => {
    expect(lightColors).toMatchObject(colors)
    expect(themePalettes.light).toBe(lightColors)
    expect(themePalettes.dark).toBe(darkColors)
  })

  test('emits a CSS variable for every light token, white and scrim included', () => {
    const vars = brandCssVariables()
    expect(Object.entries(lightColors).every(([token, hex]) => vars[`--color-${token}`] === hex)).toBe(true)
    expect(vars['--color-white']).toBe('#FFFFFF')
  })

  test('emits the dark variables from the dark palette', () => {
    const vars = themeCssVariables('dark')
    expect(Object.keys(vars)).toHaveLength(Object.keys(darkColors).length)
    expect(vars['--color-cream']).toBe(darkColors.cream)
  })

  test('takes the browser chrome color of each theme from its page background', () => {
    expect(themeColors.light.theme).toBe(lightColors.cream)
    expect(themeColors.dark.theme).toBe(darkColors.cream)
    expect(themeColors.dark.background).toBe(darkColors.cream)
  })

  test('confirms small light text on coral is not accessible in the light theme', () => {
    expect(contrastRatio(colors.cream, colors.coral)).toBeLessThan(4.5)
  })

  test('keeps coral-deep text at 4.5:1 on butter in the dark theme', () => {
    // The light brand pair is 4.42:1, a known limit of the reference identity.
    expect(contrastRatio(darkColors['coral-deep'], darkColors.butter)).toBeGreaterThanOrEqual(4.5)
  })
})

/** Contrasts of the brief (4.5:1 for text, 3:1 for UI shapes), for each theme. */
describe.each(themeNames)('%s theme contrast', (theme) => {
  const palette: ThemePalette = themePalettes[theme]
  const surfaces = ['cream', 'white', 'butter'] as const

  test.each(['cocoa', 'cocoa-soft'] as const)('keeps %s text at 4.5:1 on every surface', (text) => {
    const ratios = surfaces.map((surface) => contrastRatio(palette[text], palette[surface]))
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
  })

  test('keeps coral-deep text at 4.5:1 on the page and on cards', () => {
    const ratios = (['cream', 'white'] as const).map((surface) =>
      contrastRatio(palette['coral-deep'], palette[surface])
    )
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
  })

  test('keeps coral-deep at 3:1 or more on butter (icons, large text)', () => {
    expect(contrastRatio(palette['coral-deep'], palette.butter)).toBeGreaterThanOrEqual(3)
  })

  test('keeps cocoa text at 4.5:1 on every pastel', () => {
    const ratios = pastelTokens.map((pastel) => contrastRatio(palette.cocoa, palette[pastel]))
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
  })

  test('keeps cream text at 4.5:1 on coral-deep (primary buttons)', () => {
    expect(contrastRatio(palette.cream, palette['coral-deep'])).toBeGreaterThanOrEqual(4.5)
  })

  test('keeps coral at 3:1 against the page (focus ring, selection)', () => {
    expect(contrastRatio(palette.coral, palette.cream)).toBeGreaterThanOrEqual(3)
  })
})
