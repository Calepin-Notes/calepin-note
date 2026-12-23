import { expect, test } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { familyName, themeSelectors } from './themes'

test('applies a light theme to the page of its checked card and to its miniature', () => {
  expect(themeSelectors('nord-light')).toEqual([
    ':root:has(#theme-nord:checked)',
    ":root [data-theme-preview='nord']",
  ])
})

test('applies a dark theme only while the dark mode is checked', () => {
  expect(themeSelectors('dark')).toEqual([
    ':root:has(#appearance-dark:checked):has(#theme-calepin:checked)',
    ":root:has(#appearance-dark:checked) [data-theme-preview='calepin']",
  ])
})

test('names the reference theme after the product, the others after their palette', () => {
  expect(familyName('calepin')).toBe(brand.shortName)
  expect(familyName('gruvbox')).toBe('Gruvbox')
})
