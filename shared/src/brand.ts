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

/**
 * Colors used by the browser chrome and the PWA manifest. The manifest
 * holds one pair (light, the reference identity); the dark pair only tints
 * the browser chrome when the system prefers a dark scheme, until the dark
 * mode is derived from the tokens (SPEC §8 bis).
 */
export const themeColors = {
  light: { background: colors.cream, theme: colors.cream },
  dark: { background: colors.cocoa, theme: colors.cocoa },
} as const

/**
 * CSS custom properties for every token, consumed by the web app's Tailwind
 * theme and by HTML e-mails.
 */
export function brandCssVariables(): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [token, value] of Object.entries(colors)) {
    vars[`--color-${token}`] = value
  }
  vars['--font-display'] = fontStacks.display
  vars['--font-body'] = fontStacks.body
  vars['--font-mono'] = fontStacks.mono
  for (const [name, value] of Object.entries(radii)) {
    vars[`--radius-${name}`] = value
  }
  return vars
}
