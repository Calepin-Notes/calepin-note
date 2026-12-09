import { expect, test } from 'vitest'
import { contrastRatio, relativeLuminance } from './contrast.js'

test('gives black a luminance of 0 and white a luminance of 1', () => {
  expect(relativeLuminance('#000000')).toBe(0)
  expect(relativeLuminance('#FFFFFF')).toBe(1)
})

test('reads lowercase hex digits', () => {
  expect(relativeLuminance('#ffffff')).toBe(1)
})

test('rejects a value that is not a 6-digit hex color', () => {
  expect(() => relativeLuminance('#fff')).toThrow()
  expect(() => relativeLuminance('red')).toThrow()
})

test('gives 21 between black and white, in either order', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBe(21)
  expect(contrastRatio('#FFFFFF', '#000000')).toBe(21)
})

test('gives 1 for a color against itself', () => {
  expect(contrastRatio('#E8573A', '#E8573A')).toBe(1)
})

test('matches a known WCAG pair', () => {
  // #767676 on white is the classic "just 4.5:1" grey.
  expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2)
})
