import { writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { brand, brandCssVariables, themeColors } from '@calepin/shared/brand'

/**
 * Builds the Tailwind 4 theme from shared/src/brand.ts, so the brand file
 * stays the single source of colors, fonts and radii. The default Tailwind
 * palette is cleared: only brand tokens (plus white) exist.
 */
export function renderBrandTheme(): string {
  const declarations = Object.entries(brandCssVariables())
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n')
  return [
    '/* Generated from shared/src/brand.ts by build/brand_plugin.ts: do not edit. */',
    '@theme {',
    '  --color-*: initial;',
    '  --color-white: #ffffff;',
    declarations,
    '}',
    '',
  ].join('\n')
}

/**
 * Injects the product name and the light and dark browser theme colors
 * into index.html.
 */
export function renderHead(html: string): string {
  return html
    .replaceAll('%BRAND_NAME%', brand.name)
    .replaceAll('%THEME_COLOR_DARK%', themeColors.dark.theme)
    .replaceAll('%THEME_COLOR%', themeColors.light.theme)
}

export function brandPlugin(outputFile: string): Plugin {
  return {
    name: 'calepin-brand',
    buildStart() {
      writeFileSync(outputFile, renderBrandTheme())
    },
    transformIndexHtml(html) {
      return renderHead(html)
    },
  }
}
