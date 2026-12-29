import { writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import {
  brand,
  brandCssVariables,
  isDarkTheme,
  themeColors,
  themeCssVariables,
  themeAppearance,
  themeNames,
} from '@calepin/shared/brand'

function declarations(vars: Record<string, string>, indent: string): string[] {
  return Object.entries(vars).map(([name, value]) => `${indent}${name}: ${value};`)
}

/**
 * Builds the Tailwind 4 theme from shared/src/brand.ts, so the brand file
 * stays the single source of colors, fonts, radii and density. The default
 * Tailwind palette is cleared: only the theme tokens exist.
 *
 * Every other theme redefines the same variables (SPEC §8.9, §8 bis): every
 * utility keeps working. A theme applies when `<html data-theme="<name>">`
 * (set by the app from the user's choice and the system, or put on an
 * element to preview a theme inside another one, the light theme
 * included); before the app
 * has set the attribute, the dark theme follows a system that prefers a
 * dark scheme. `.print-light` puts an element back to the light theme on
 * paper. The `dark:` variant matches every dark theme and all its
 * descendants, a nested preview of a light theme included: previews only
 * use token utilities, never `dark:`.
 */
export function renderBrandTheme(): string {
  const darkSelectors = themeNames.filter(isDarkTheme).map((theme) => `[data-theme=${theme}]`)
  const variant = darkSelectors.flatMap((selector) => [selector, `${selector} *`]).join(', ')
  const themeBlocks = themeNames.flatMap((theme) => [
    `  [data-theme='${theme}'] {`,
    ...declarations(themeCssVariables(theme), '    '),
    `    color-scheme: ${themeAppearance[theme]};`,
    '  }',
  ])
  return [
    '/* Generated from shared/src/brand.ts by build/brand_plugin.ts: do not edit. */',
    '@theme {',
    '  --color-*: initial;',
    ...declarations(brandCssVariables(), '  '),
    '}',
    '',
    `@custom-variant dark (&:where(${variant}));`,
    '',
    '@layer base {',
    '  :root {',
    '    color-scheme: light;',
    '  }',
    ...themeBlocks,
    '  @media (prefers-color-scheme: dark) {',
    '    :root:not([data-theme]) {',
    ...declarations(themeCssVariables('dark'), '      '),
    '      color-scheme: dark;',
    '    }',
    '  }',
    '  @media print {',
    '    .print-light {',
    ...declarations(themeCssVariables('light'), '      '),
    '      color-scheme: light;',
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
