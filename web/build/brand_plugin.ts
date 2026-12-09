import { writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { brand, brandCssVariables, themeColors, themeCssVariables } from '@calepin/shared/brand'

function declarations(vars: Record<string, string>, indent: string): string[] {
  return Object.entries(vars).map(([name, value]) => `${indent}${name}: ${value};`)
}

/**
 * Builds the Tailwind 4 theme from shared/src/brand.ts, so the brand file
 * stays the single source of colors, fonts and radii. The default Tailwind
 * palette is cleared: only the theme tokens exist.
 *
 * The dark theme redefines the same variables (SPEC §8.9, §8 bis): every
 * utility keeps working. It applies when `<html data-theme="dark">` (set by
 * the app from the user's choice or the system), and before the app has
 * set the attribute, when the system prefers a dark scheme.
 */
export function renderBrandTheme(): string {
  const dark = themeCssVariables('dark')
  return [
    '/* Generated from shared/src/brand.ts by build/brand_plugin.ts: do not edit. */',
    '@theme {',
    '  --color-*: initial;',
    ...declarations(brandCssVariables(), '  '),
    '}',
    '',
    '@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));',
    '',
    '@layer base {',
    '  :root {',
    '    color-scheme: light;',
    '  }',
    "  [data-theme='dark'] {",
    ...declarations(dark, '    '),
    '    color-scheme: dark;',
    '  }',
    '  @media (prefers-color-scheme: dark) {',
    '    :root:not([data-theme]) {',
    ...declarations(dark, '      '),
    '      color-scheme: dark;',
    '    }',
    '  }',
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
