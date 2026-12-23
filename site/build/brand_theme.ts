import { writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { appearanceOf, brandCssVariables, themeCssVariables, themeNames } from '@calepin/shared/brand'
import { themeSelectors } from '../src/themes'

function declarationsOf(variables: Record<string, string>): string[] {
  return Object.entries(variables).map(([name, value]) => `  ${name}: ${value};`)
}

/**
 * Tailwind 4 theme of the site from shared/src/brand.ts, so the brand file
 * stays the single source of colors, fonts and radii. The default Tailwind
 * palette is cleared: only the brand tokens exist. The page opens on the
 * reference theme, light; the app's other themes follow as plain rules, which
 * the radio buttons of the theme picker turn on.
 */
export function renderSiteTheme(): string {
  return [
    '/* Generated from shared/src/brand.ts by build/brand_theme.ts: do not edit. */',
    '@theme {',
    '  --color-*: initial;',
    ...declarationsOf(brandCssVariables()),
    '}',
    ...themeNames.flatMap((theme) => [
      `${themeSelectors(theme).join(',\n')} {`,
      `  color-scheme: ${appearanceOf(theme)};`,
      ...declarationsOf(themeCssVariables(theme)),
      '}',
    ]),
    '',
  ].join('\n')
}

/** Writes the theme before every build and dev start. */
export function brandThemePlugin(outputFile: string): Plugin {
  return {
    name: 'calepin-site-brand',
    buildStart() {
      writeFileSync(outputFile, renderSiteTheme())
    },
  }
}
