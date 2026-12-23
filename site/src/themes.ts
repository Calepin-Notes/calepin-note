import { appearanceOf, brand, themeFamilyOf, type ThemeFamily, type ThemeName } from '@calepin/shared/brand'

/**
 * The theme switch of the page works without a script: its radio buttons are
 * read by the stylesheet (`:has(…:checked)`, build/brand_theme.ts). These ids
 * tie the two together.
 */
export const darkInputId = 'appearance-dark'

export function familyInputId(family: ThemeFamily): string {
  return `theme-${family}`
}

/** Name of a color theme, the same in every language; the reference theme has the product's. */
export function familyName(family: ThemeFamily): string {
  return family === 'calepin' ? brand.shortName : family.charAt(0).toUpperCase() + family.slice(1)
}

/**
 * Where a theme applies: the whole page when its radio buttons are checked,
 * and the miniature of its family (`data-theme-preview`), always shown in the
 * appearance of the page.
 */
export function themeSelectors(theme: ThemeName): string[] {
  const family = themeFamilyOf(theme)
  const page = appearanceOf(theme) === 'dark' ? `:root:has(#${darkInputId}:checked)` : ':root'
  return [`${page}:has(#${familyInputId(family)}:checked)`, `${page} [data-theme-preview='${family}']`]
}
