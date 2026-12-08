import { describe, expect, it } from 'vitest'
import { brand, brandCssVariables, colors, pastelTokens, themeColors } from './brand.js'

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('brand', () => {
  it('exposes a name and a tagline for every locale', () => {
    expect(brand.name.length).toBeGreaterThan(0)
    expect(brand.tagline.fr.length).toBeGreaterThan(0)
    expect(brand.tagline.en.length).toBeGreaterThan(0)
  })

  it('declares every color as a 6-digit hex value', () => {
    for (const value of Object.values(colors)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/)
    }
  })

  it('emits a CSS variable for every color token', () => {
    const vars = brandCssVariables()
    for (const token of Object.keys(colors)) {
      expect(vars[`--color-${token}`]).toBeDefined()
    }
  })

  it('keeps body text pairs at 4.5:1 or more', () => {
    expect(contrast(colors.cocoa, colors.cream)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colors['cocoa-soft'], colors.cream)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colors.cocoa, colors.butter)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colors.cream, colors['coral-deep'])).toBeGreaterThanOrEqual(4.5)
    for (const pastel of pastelTokens) {
      expect(contrast(colors.cocoa, colors[pastel])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('takes the light and dark browser chrome colors from the palette', () => {
    const palette: string[] = Object.values(colors)
    for (const scheme of Object.values(themeColors)) {
      expect(palette).toContain(scheme.theme)
      expect(palette).toContain(scheme.background)
    }
    expect(themeColors.dark.theme).not.toBe(themeColors.light.theme)
  })

  it('confirms small light text on coral is not accessible', () => {
    expect(contrast(colors.cream, colors.coral)).toBeLessThan(4.5)
  })
})
