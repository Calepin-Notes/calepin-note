import { writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { brandCssVariables } from '@calepin/shared/brand'

/**
 * Tailwind 4 theme of the site from shared/src/brand.ts, so the brand file
 * stays the single source of colors, fonts and radii. The default Tailwind
 * palette is cleared: only the brand tokens exist. The site is light only.
 */
export function renderSiteTheme(): string {
  const declarations = Object.entries(brandCssVariables()).map(([name, value]) => `  ${name}: ${value};`)
  return [
    '/* Generated from shared/src/brand.ts by build/brand_theme.ts: do not edit. */',
    '@theme {',
    '  --color-*: initial;',
    ...declarations,
    '}',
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
