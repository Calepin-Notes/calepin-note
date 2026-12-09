/**
 * Single source of truth for the product identity.
 *
 * "Calepin Notes" is a working name (not legally cleared yet). Renaming the
 * product, changing its tagline or its colors must only require editing this
 * file: the SPA, the PWA manifest, transactional e-mails and the MCP server
 * all read from here.
 */

export const brand = {
  /** Display name, used in sentences and titles. */
  name: 'Calepin Notes',
  /** Short name for home screens and narrow places. */
  shortName: 'Calepin',
  /** Machine-friendly identifier (cookies, storage keys, MCP server name). */
  slug: 'calepin-notes',
  /** Name advertised by the MCP server. */
  mcpServerName: 'calepin-notes',
  /** Custom URL scheme used by the desktop app (calepin://note/<id>). */
  urlScheme: 'calepin',
  /** Production domain. Runtime URLs come from APP_URL; this is the default. */
  domain: 'calepin-notes.app',
  /** Default sender for transactional e-mails. */
  mailFrom: {
    address: 'no-reply@calepin-notes.app',
    name: 'Calepin Notes',
  },
  /** Provisional tagline, per locale. */
  tagline: {
    fr: 'Vos notes Markdown, partout, même hors ligne.',
    en: 'Your Markdown notes, everywhere, even offline.',
  },
} as const

/**
 * Color tokens (see docs/brand-brief.md). Coral is reserved for actions and
 * selection; small light text must sit on coral-deep, never on coral.
 */
export const colors = {
  'coral': '#E8573A',
  'coral-deep': '#C4442B',
  'sun': '#F6C445',
  'mint': '#8FD9BC',
  'lavender': '#C9BEF2',
  'rose': '#F6CAD6',
  'butter': '#FCF1CC',
  'outline': '#F5DF9B',
  'cream': '#FFFBF2',
  'cocoa': '#2A1F14',
  'cocoa-soft': '#6A5A3E',
} as const

export type ColorToken = keyof typeof colors

/** Pastels used to classify notebooks and tags. */
export const pastelTokens = ['mint', 'lavender', 'rose', 'sun'] as const satisfies readonly ColorToken[]
export type PastelToken = (typeof pastelTokens)[number]

/** Self-hosted font families (never loaded from a CDN). */
export const fonts = {
  display: { family: 'Nunito', weights: [800, 900] },
  body: { family: 'Inter', weights: [400, 500, 600] },
  mono: { family: 'JetBrains Mono', weights: [400, 500] },
} as const

export const fontStacks = {
  display: `"${fonts.display.family}", system-ui, sans-serif`,
  body: `"${fonts.body.family}", system-ui, sans-serif`,
  mono: `"${fonts.mono.family}", ui-monospace, monospace`,
} as const

export const radii = {
  card: '24px',
  control: '16px',
  tile: '10px',
  code: '12px',
  pill: '999px',
} as const

/** Color themes of the apps: light is the reference identity (SPEC §8 bis). */
export const themeNames = ['light', 'dark'] as const
export type ThemeName = (typeof themeNames)[number]

/**
 * Tokens a theme defines: the brand colors, plus `white` (cards, fields,
 * menus) and `scrim` (the veil behind dialogs), which only themes need.
 */
export type ThemeToken = ColorToken | 'white' | 'scrim'
export type ThemePalette = Readonly<Record<ThemeToken, string>>

/** The reference identity, as designed in the brief. */
export const lightColors: ThemePalette = {
  ...colors,
  white: '#FFFFFF',
  scrim: colors.cocoa,
}

/**
 * Dark mode derived from the tokens (SPEC §8.9, §8 bis): same token names,
 * warm cocoa-based surfaces (never pure black), light cocoa text, deep
 * pastels that light text sits on, and a lighter coral so that accents stay
 * legible. `coral-deep` is light here: as a fill it carries `cream` text,
 * which turns dark, so the pair keeps its contrast.
 */
export const darkColors: ThemePalette = {
  'coral': '#F06A4B',
  'coral-deep': '#FF8A6E',
  'sun': '#6B5418',
  'mint': '#22533F',
  'lavender': '#463C74',
  'rose': '#6B3343',
  'butter': '#2E2519',
  'outline': '#5A4728',
  'cream': '#1E1812',
  'cocoa': '#F7EFE1',
  'cocoa-soft': '#CDBB98',
  'white': '#2A221A',
  'scrim': '#0F0B07',
}

export const themePalettes: Readonly<Record<ThemeName, ThemePalette>> = {
  light: lightColors,
  dark: darkColors,
}

/**
 * Colors of the browser chrome (`<meta name="theme-color">`) for each
 * theme. The PWA manifest only has one pair and no standard dark field: it
 * keeps the light pair, the reference identity.
 */
export const themeColors = {
  light: { background: lightColors.cream, theme: lightColors.cream },
  dark: { background: darkColors.cream, theme: darkColors.cream },
} as const

/** `--color-<token>` custom properties of a theme. */
export function themeCssVariables(theme: ThemeName): Record<string, string> {
  return Object.fromEntries(
    Object.entries(themePalettes[theme]).map(([token, value]) => [`--color-${token}`, value])
  )
}

/**
 * CSS custom properties for every token (light theme), fonts and radii,
 * consumed by the web app's Tailwind theme.
 */
export function brandCssVariables(): Record<string, string> {
  const vars: Record<string, string> = themeCssVariables('light')
  vars['--font-display'] = fontStacks.display
  vars['--font-body'] = fontStacks.body
  vars['--font-mono'] = fontStacks.mono
  for (const [name, value] of Object.entries(radii)) {
    vars[`--radius-${name}`] = value
  }
  return vars
}
