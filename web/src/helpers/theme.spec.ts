import { describe, expect, test } from 'vitest'
import { themeColors, themeFamilies } from '@calepin/shared/brand'
import {
  browserThemeColor,
  effectiveTheme,
  nextThemeFamily,
  oppositeAppearance,
  parseThemeFamily,
  parseThemePreference,
  themeFamilyToRecord,
} from './theme'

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

test('reads a stored color theme', () => {
  expect(parseThemeFamily('"graphite"')).toBe('graphite')
  expect(parseThemeFamily('"calepin"')).toBe('calepin')
})

test('falls back to Calepin for any other color theme', () => {
  expect(parseThemeFamily(null)).toBe('calepin')
  expect(parseThemeFamily('"graphite-dark"')).toBe('calepin')
  expect(parseThemeFamily('{not json')).toBe('calepin')
})

test('follows the system scheme when the preference is system', () => {
  expect(effectiveTheme('system', 'calepin', true)).toBe('dark')
  expect(effectiveTheme('system', 'calepin', false)).toBe('light')
  expect(effectiveTheme('system', 'graphite', true)).toBe('graphite-dark')
  expect(effectiveTheme('system', 'graphite', false)).toBe('graphite-light')
})

test('keeps a forced appearance whatever the system prefers', () => {
  expect(effectiveTheme('light', 'calepin', true)).toBe('light')
  expect(effectiveTheme('dark', 'calepin', false)).toBe('dark')
  expect(effectiveTheme('light', 'graphite', true)).toBe('graphite-light')
  expect(effectiveTheme('dark', 'graphite', false)).toBe('graphite-dark')
})

test('switches to the other appearance', () => {
  expect(oppositeAppearance('light')).toBe('dark')
  expect(oppositeAppearance('dark')).toBe('light')
  expect(oppositeAppearance('graphite-light')).toBe('dark')
  expect(oppositeAppearance('graphite-dark')).toBe('light')
})

test('keeps each scheme its color in the browser chrome when following the system', () => {
  expect(browserThemeColor('system', 'calepin', '(prefers-color-scheme: dark)')).toBe(themeColors.dark.theme)
  expect(browserThemeColor('system', 'calepin', '(prefers-color-scheme: light)')).toBe(
    themeColors.light.theme
  )
  expect(browserThemeColor('system', 'calepin', null)).toBe(themeColors.light.theme)
})

test('tints the browser chrome with the chosen color theme', () => {
  expect(browserThemeColor('system', 'graphite', '(prefers-color-scheme: dark)')).toBe(
    themeColors['graphite-dark'].theme
  )
  expect(browserThemeColor('light', 'graphite', '(prefers-color-scheme: dark)')).toBe(
    themeColors['graphite-light'].theme
  )
})

test('tints the browser chrome with a forced appearance on every scheme', () => {
  expect(browserThemeColor('dark', 'calepin', '(prefers-color-scheme: light)')).toBe(themeColors.dark.theme)
  expect(browserThemeColor('light', 'calepin', '(prefers-color-scheme: dark)')).toBe(themeColors.light.theme)
})

describe('nextThemeFamily', () => {
  test('walks every family in the picker order and comes back to Calepin', () => {
    const walked = themeFamilies.map((family) => nextThemeFamily(family))

    expect(walked).toEqual([...themeFamilies.slice(1), 'calepin'])
  })
})

describe('themeFamilyToRecord', () => {
  test('records nothing when the account already has the family', () => {
    expect(themeFamilyToRecord('nord', 'nord')).toBeNull()
  })

  test('records nothing when neither the account nor the device ever chose', () => {
    expect(themeFamilyToRecord(null, 'calepin')).toBeNull()
  })

  test('records the family of the device when the account has none', () => {
    expect(themeFamilyToRecord(null, 'graphite')).toBe('graphite')
  })

  test('records a change, back to Calepin included', () => {
    expect(themeFamilyToRecord('nord', 'gruvbox')).toBe('gruvbox')
    expect(themeFamilyToRecord('nord', 'calepin')).toBe('calepin')
  })
})

describe('with the open palettes', () => {
  test.each(themeFamilies)('reads %s back from the storage', (family) => {
    expect(parseThemeFamily(JSON.stringify(family))).toBe(family)
  })

  test('shows a family in the appearance chosen or in the system one', () => {
    expect(effectiveTheme('dark', 'solarized', false)).toBe('solarized-dark')
    expect(effectiveTheme('system', 'catppuccin', true)).toBe('catppuccin-dark')
    expect(effectiveTheme('system', 'gruvbox', false)).toBe('gruvbox-light')
  })

  test('tints the browser chrome with the family colors', () => {
    expect(browserThemeColor('system', 'nord', '(prefers-color-scheme: dark)')).toBe(
      themeColors['nord-dark'].theme
    )
  })
})
