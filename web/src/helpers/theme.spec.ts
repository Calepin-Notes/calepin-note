import { expect, test } from 'vitest'
import { themeColors } from '@calepin/shared/brand'
import { browserThemeColor, effectiveTheme, oppositeTheme, parseThemePreference } from './theme'

test('reads a stored preference', () => {
  expect(parseThemePreference('"dark"')).toBe('dark')
  expect(parseThemePreference('"light"')).toBe('light')
  expect(parseThemePreference('"system"')).toBe('system')
})

test('falls back to the system for anything else', () => {
  expect(parseThemePreference(null)).toBe('system')
  expect(parseThemePreference('"sepia"')).toBe('system')
  expect(parseThemePreference('{not json')).toBe('system')
  expect(parseThemePreference('42')).toBe('system')
})

test('follows the system scheme when the preference is system', () => {
  expect(effectiveTheme('system', true)).toBe('dark')
  expect(effectiveTheme('system', false)).toBe('light')
})

test('keeps a forced theme whatever the system prefers', () => {
  expect(effectiveTheme('light', true)).toBe('light')
  expect(effectiveTheme('dark', false)).toBe('dark')
})

test('switches to the other theme', () => {
  expect(oppositeTheme('light')).toBe('dark')
  expect(oppositeTheme('dark')).toBe('light')
})

test('keeps each scheme its color in the browser chrome when following the system', () => {
  expect(browserThemeColor('system', '(prefers-color-scheme: dark)')).toBe(themeColors.dark.theme)
  expect(browserThemeColor('system', '(prefers-color-scheme: light)')).toBe(themeColors.light.theme)
  expect(browserThemeColor('system', null)).toBe(themeColors.light.theme)
})

test('tints the browser chrome with a forced theme on every scheme', () => {
  expect(browserThemeColor('dark', '(prefers-color-scheme: light)')).toBe(themeColors.dark.theme)
  expect(browserThemeColor('light', '(prefers-color-scheme: dark)')).toBe(themeColors.light.theme)
})
