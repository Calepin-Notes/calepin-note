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
  /**
   * Bundle identifier of the desktop app. It names the app's data directory
   * on the user's computer: changing it orphans the local notes of every
   * installed copy.
   */
  desktopIdentifier: 'app.calepin-notes.desktop',
  /**
   * Identifier of the phone app, its own data included: changing it orphans
   * them. No hyphen, which Android refuses.
   */
  mobileIdentifier: 'app.calepinnotes.mobile',
  /** Oldest iOS the phone app runs on. */
  iosMinimumSystemVersion: '17.0',
  /** Domain of the marketing site (site/). */
  domain: 'calepinnotes.com',
  /**
   * Production domain of the app. Runtime URLs come from APP_URL; this is the
   * default, and the server the desktop app talks to.
   */
  appDomain: 'app.calepinnotes.com',
  /**
   * Public GitHub repository (owner/name) whose releases hold the installers
   * and the update feed of the desktop app: no code there. Installed apps look
   * for their updates in it: renaming or closing it cuts them off.
   */
  downloadsRepository: 'Calepin-Notes/calepin-releases',
  /**
   * Fixed names under which every release also publishes its installers, so
   * `releases/latest/download/<name>` always serves the latest one.
   */
  desktopDownloads: {
    /** Apple silicon. */
    macos: 'Calepin-Notes-macOS.dmg',
    macosIntel: 'Calepin-Notes-macOS-Intel.dmg',
    windows: 'Calepin-Notes-Windows-setup.exe',
    appImage: 'Calepin-Notes-Linux.AppImage',
    deb: 'Calepin-Notes-Linux.deb',
  },
  /** Oldest macOS the desktop app runs on (bundle setting, shown on the site). */
  desktopMinimumSystemVersion: '12.0',
  /** Default sender for transactional e-mails. */
  mailFrom: {
    address: 'no-reply@calepinnotes.com',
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
 * selection; small light text must sit on accent-strong, never on accent.
 */
export const colors = {
  'accent': '#E8573A',
  'accent-strong': '#C4442B',
  'sun': '#F6C445',
  'mint': '#8FD9BC',
  'lavender': '#C9BEF2',
  'rose': '#F6CAD6',
  'surface-muted': '#FCF1CC',
  'line': '#F5DF9B',
  'page': '#FFFBF2',
  'ink': '#2A1F14',
  'ink-soft': '#6A5A3E',
} as const

export type ColorToken = keyof typeof colors

/** Pastels used to classify notebooks and tags, never to tell a status (`statusTokens`). */
export const pastelTokens = [
  'mint',
  'lavender',
  'rose',
  'sun',
] as const satisfies readonly ColorToken[]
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

/**
 * Corner radii. The interface is dense (SPEC §8 bis): 7px for controls, 12px
 * for the larger blocks.
 */
export const radii = {
  card: '12px',
  control: '7px',
  tile: '6px',
  code: '7px',
  pill: '999px',
} as const

/**
 * Density of the interface (SPEC §8 bis): 14px text on a 20px line, 1px
 * borders. Touch screens keep 44px targets (handled in the components).
 */
export const density = {
  textUi: '0.875rem',
  leadingUi: '1.4286',
  borderWidth: '1px',
} as const

/**
 * Color themes of the apps (SPEC §8 bis). Each family comes in light and
 * dark: Calepin, the reference identity (`light`, `dark`), and optional
 * ones named `<family>-light` and `<family>-dark`. Graphite uses the
 * Tailwind CSS palette; Nord, Solarized, Catppuccin and Gruvbox are open
 * palettes used under their own names and licenses (`themeCredits`).
 */
export const themeFamilies = [
  'calepin',
  'graphite',
  'nord',
  'solarized',
  'catppuccin',
  'gruvbox',
] as const
export type ThemeFamily = (typeof themeFamilies)[number]

/** The family of a new account and of a device that never chose. */
export const defaultThemeFamily: ThemeFamily = 'calepin'

export function isThemeFamily(value: unknown): value is ThemeFamily {
  return (themeFamilies as readonly unknown[]).includes(value)
}

export const themeAppearances = ['light', 'dark'] as const
export type ThemeAppearance = (typeof themeAppearances)[number]

export type ThemeName = ThemeAppearance | `${Exclude<ThemeFamily, 'calepin'>}-${ThemeAppearance}`

/** The theme of a family for an appearance. */
export function themeOf(family: ThemeFamily, appearance: ThemeAppearance): ThemeName {
  return family === 'calepin' ? appearance : `${family}-${appearance}`
}

/** Every theme, family by family, light then dark. */
export const themeNames: readonly ThemeName[] = themeFamilies.flatMap((family) =>
  themeAppearances.map((appearance) => themeOf(family, appearance))
)

/** The family a theme belongs to. */
export function themeFamilyOf(theme: ThemeName): ThemeFamily {
  return themeFamilies.find((family) => theme.startsWith(`${family}-`)) ?? 'calepin'
}

/** Whether a theme is light or dark (color scheme, code, diagrams, logo). */
export function appearanceOf(theme: ThemeName): ThemeAppearance {
  return theme === 'dark' || theme.endsWith('-dark') ? 'dark' : 'light'
}

/** Whether each theme is light or dark. */
export const themeAppearance = Object.fromEntries(
  themeNames.map((theme) => [theme, appearanceOf(theme)])
) as Readonly<Record<ThemeName, ThemeAppearance>>

export function isDarkTheme(theme: ThemeName): boolean {
  return appearanceOf(theme) === 'dark'
}

/**
 * Where the colors of a family come from. The open palettes keep their
 * name and their license; the notice is shown with the theme picker's
 * documentation (docs/brand-brief.md) and kept here with the values.
 */
export interface ThemeCredit {
  /** Name of the palette, never translated. */
  name: string
  author: string
  license: string
  url: string
}

export const themeCredits: Readonly<Record<Exclude<ThemeFamily, 'calepin'>, ThemeCredit>> = {
  graphite: {
    name: 'Tailwind CSS',
    author: 'Tailwind Labs, Inc.',
    license: 'MIT',
    url: 'https://github.com/tailwindlabs/tailwindcss',
  },
  nord: {
    name: 'Nord',
    author: 'Sven Greb',
    license: 'MIT',
    url: 'https://github.com/nordtheme/nord',
  },
  solarized: {
    name: 'Solarized',
    author: 'Ethan Schoonover',
    license: 'MIT',
    url: 'https://github.com/altercation/solarized',
  },
  catppuccin: {
    name: 'Catppuccin',
    author: 'Catppuccin',
    license: 'MIT',
    url: 'https://github.com/catppuccin/palette',
  },
  gruvbox: {
    name: 'Gruvbox',
    author: 'Pavel Pertsev',
    license: 'MIT',
    url: 'https://github.com/morhetz/gruvbox',
  },
}

/**
 * Tokens a theme defines: the brand colors, plus `panel` (the note list,
 * between the sidebar and the editor), `surface` (editor, cards, fields,
 * menus), `scrim` (the veil behind dialogs), `selected` (the background
 * of the selected row in the sidebar and the note list, and of the text
 * selected in the editor), the status roles (`statusTokens`) and the notice
 * roles (`noticeTokens`), which only themes need.
 */
export type ThemeToken =
  | ColorToken
  | 'panel'
  | 'surface'
  | 'scrim'
  | 'selected'
  | StatusToken
  | (typeof noticeTokens)[number]
/**
 * Every palette stacks its surfaces in one order, a visible step apart
 * (brand.spec.ts): `surface-muted`, `page` and `panel`, `surface`, from the darkest
 * to the lightest in a light theme; `page` and `panel`, `surface`, `surface-muted` in
 * a dark one. `surface` is the raised plane: always lighter than the page.
 */
export type ThemePalette = Readonly<Record<ThemeToken, string>>

/**
 * What happened, whatever the theme: `danger` (invalid field, failure,
 * destructive action), `success` (done, added) and `warning` (something
 * needs attention, nothing is lost). Text, icons and borders; never the
 * accent nor a pastel, which only classify.
 */
export const statusTokens = ['danger', 'success', 'warning'] as const
export type StatusToken = (typeof statusTokens)[number]

/**
 * What a passage of a note is, when it is no status: `info` (blue, good to
 * know) and `important` (violet, not to be missed). Side bars and tints of
 * the Markdown alerts only: the app says nothing of its own with them.
 */
export const noticeTokens = ['info', 'important'] as const

/** Color of each kind of Markdown alert: one hue per kind, the same in every theme. */
export const alertTokens = {
  note: 'info',
  tip: 'success',
  important: 'important',
  warning: 'warning',
  caution: 'danger',
} as const satisfies Record<string, ThemeToken>

/**
 * Share of a status color in its tint, `<status>-tint`: the background of an
 * alert, a badge or a diff line. Translucent, over any surface; it carries
 * `ink` text only.
 */
export const statusTintShare = 0.16

/**
 * Colors drawn over any surface, derived from the tokens of a theme: a token
 * and its share, the rest being the surface.
 */
export interface OverlayColor {
  token: ThemeToken
  share: number
}

export const overlayNames = ['control', 'hover', 'veil'] as const
export type OverlayName = (typeof overlayNames)[number]

/**
 * - `control`: border of fields and controls, 3:1 on every surface
 *   (`line` is for hairlines and cards);
 * - `hover`: row or button under the cursor, darker in a light theme, lighter
 *   in a dark one;
 * - `veil`: what is behind a dialog. A dark page has no room to get much
 *   darker: its veil is thicker, so that its text and controls recede.
 */
export function overlayColors(
  appearance: ThemeAppearance
): Readonly<Record<OverlayName, OverlayColor>> {
  return {
    control: { token: 'ink-soft', share: 0.75 },
    hover: { token: 'ink', share: 0.05 },
    veil: { token: 'scrim', share: appearance === 'dark' ? 0.7 : 0.4 },
  }
}

/** The reference identity, as designed in the brief. */
export const lightColors: ThemePalette = {
  ...colors,
  panel: '#FEF7E4', // between surface-muted and surface: page is too close to surface
  surface: '#FFFFFF',
  scrim: colors.ink,
  selected: colors.line,
  danger: '#B3204A', // raspberry: the hue of rose, deep enough for text
  success: '#1F7A5C', // the hue of mint, deep enough for text
  warning: '#8A5A00', // the hue of sun, deep enough for text
  info: '#2F6DA8', // a blue the brand has nowhere else, soft like its pastels
  important: '#6B4FC0', // the hue of lavender, deep enough for text
}

/**
 * Dark mode derived from the tokens (SPEC §8.9, §8 bis): same token names,
 * warm ink-based surfaces (never pure black), light ink text, deep
 * pastels that light text sits on, and a lighter accent so that accents stay
 * legible. `accent-strong` is light here: as a fill it carries `page` text,
 * which turns dark, so the pair keeps its contrast.
 */
export const darkColors: ThemePalette = {
  'accent': '#F06A4B',
  'accent-strong': '#FF8A6E',
  'sun': '#6B5418',
  'mint': '#22533F',
  'lavender': '#463C74',
  'rose': '#6B3343',
  'surface-muted': '#352B1E',
  'line': '#5F4C2C',
  'page': '#1E1812',
  'ink': '#F7EFE1',
  'ink-soft': '#CDBB98',
  'panel': '#1E1812', // page
  'surface': '#2A221A',
  'scrim': '#0F0B07',
  'selected': '#524227',
  'danger': '#FF8FA3', // the same raspberry, light
  'success': '#8FD9BC', // the light theme's mint
  'warning': '#F6C445', // the light theme's sun
  'info': '#8EC1F0', // the same blue, light
  'important': '#C9BEF2', // the light theme's lavender
}

/**
 * Graphite, light: neutral grays and one blue accent. The values come
 * from the Tailwind CSS palette (MIT, SPEC §8), one per token role.
 * Translucent text (87% and 60% black) is flattened on the page, and the
 * selection is one step lighter so that muted text keeps 4.5:1 on it.
 */
export const graphiteLightColors: ThemePalette = {
  'accent': '#3B82F6', // blue-500, primary color
  'accent-strong': '#1D4ED8', // blue-700, active primary
  'sun': '#FDE68A', // amber-200
  'mint': '#BBF7D0', // green-200
  'lavender': '#C4B5FD', // violet-300: violet-200 is too close to rose-200
  'rose': '#FECDD3', // rose-200
  'surface-muted': '#EFF0F2', // between gray-100 and gray-200, sidebar
  'line': '#D4D4D4', // neutral-300
  'page': '#F8F8F7', // stone-50, one step darker, page
  'ink': '#212121', // black at 87%
  'ink-soft': '#606060', // black at 62%
  'panel': '#F8F8F7', // page, note list
  'surface': '#FFFFFF', // editor, fields, menus
  'scrim': '#000000',
  'selected': '#D5DCE6', // between slate-200 and slate-300
  'danger': '#B91C1C', // red-700
  'success': '#157D3C', // green-700, adjusted (4.6:1 as is)
  'warning': '#B05109', // amber-700, adjusted (4.6:1 as is)
  'info': '#0369A1', // sky-700
  'important': '#7E22CE', // purple-700
}

/** Graphite, dark: same roles on the neutral-900/950 surfaces. */
export const graphiteDarkColors: ThemePalette = {
  'accent': '#60A5FA', // blue-400
  'accent-strong': '#93C5FD', // blue-300: carries dark (page) text
  'sun': '#78350F', // amber-900
  'mint': '#14532D', // green-900
  'lavender': '#4C1D95', // violet-900
  'rose': '#881337', // rose-900
  'surface-muted': '#212121', // between neutral-800 and 900, sidebar
  'line': '#404040', // neutral-700
  'page': '#0A0A0A', // neutral-950, page
  'ink': '#DEDEDE', // neutral-50 at 87%
  'ink-soft': '#A2A2A2', // neutral-50 at 63%
  'panel': '#0A0A0A', // page, note list
  'surface': '#171717', // neutral-900, editor
  'scrim': '#000000',
  'selected': '#2B3A50', // between slate-800 and slate-700
  'danger': '#F87171', // red-400
  'success': '#4ADE80', // green-400
  'warning': '#FBBF24', // amber-400
  'info': '#38BDF8', // sky-400
  'important': '#C084FC', // purple-400
}

/*
 * The four open palettes below follow the same rules. A token takes the
 * palette's own color for its role whenever that color meets the brief's
 * contrasts; a value marked "adjusted" is the palette's color moved toward
 * black or white, just enough for 4.5:1 (text) or 3:1 (shapes). No palette
 * has pastels that carry text: the four classification tints mix an accent
 * with the page background ("mixed"). Where two of them came out too close, or
 * where one left the hues of its name, hue and saturation are pushed apart at
 * about the same lightness ("spread"), so that the four can be told apart
 * (brand.spec.ts).
 */

/** Nord, light (Snow Storm surfaces, Polar Night text, Frost accent). */
export const nordLightColors: ThemePalette = {
  'accent': '#5E81AC', // nord10
  'accent-strong': '#506E92', // nord10, adjusted (3.5:1 as is)
  'sun': '#EBCB8B', // nord13
  'mint': '#A3BE8C', // nord14
  'lavender': '#B395B8', // nord15, spread: a violet, as is a pink
  'rose': '#D88B7E', // nord12, spread: a red, as is an orange
  'surface-muted': '#E5E9F0', // nord5, sidebar
  'line': '#CFD6E3', // nord4, adjusted
  'page': '#ECEFF4', // nord6
  'ink': '#2E3440', // nord0
  'ink-soft': '#4C566A', // nord3
  'panel': '#ECEFF4', // nord6
  'surface': '#F8F9FB', // nord6 mixed with white: the palette has no lighter tone
  'scrim': '#2E3440', // nord0
  'selected': '#CFD6E3', // nord4, adjusted
  'danger': '#9F5158', // nord11, adjusted (3.4:1 as is)
  'success': '#537037', // nord14, adjusted (1.6:1 as is)
  'warning': '#816423', // nord13, adjusted (1.3:1 as is)
  'info': '#4B6A90', // nord10, adjusted
  'important': '#825B7C', // nord15, adjusted
}

/** Nord, dark (Polar Night surfaces, Snow Storm text, Frost accent). */
export const nordDarkColors: ThemePalette = {
  'accent': '#88C0D0', // nord8
  'accent-strong': '#88C0D0', // nord8: carries dark (page) text
  'sun': '#785B39', // nord13 mixed with nord0, spread
  'mint': '#3D665E', // nord14 mixed with nord0, spread
  'lavender': '#6B5C7B', // nord15 mixed with nord0, spread
  'rose': '#67424A', // nord11 mixed with nord0, spread
  'surface-muted': '#3B4252', // nord1, sidebar
  'line': '#4C566A', // nord3
  'page': '#2E3440', // nord0
  'ink': '#ECEFF4', // nord6
  'ink-soft': '#D8DEE9', // nord4
  'panel': '#2E3440', // nord0
  'surface': '#343B49', // nord0 mixed with nord1
  'scrim': '#000000',
  'selected': '#4C566A', // nord3
  'danger': '#DAA2A8', // nord11, adjusted (2.5:1 as is)
  'success': '#A3BE8C', // nord14
  'warning': '#EBCB8B', // nord13
  'info': '#9DB6CF', // nord9, adjusted
  'important': '#BEA5D2', // nord15, adjusted
}

/**
 * Solarized, light. Body text is base02 and secondary text a darker
 * base01: the palette's own body text (base00) is 4.1:1 on base3.
 */
export const solarizedLightColors: ThemePalette = {
  'accent': '#268BD2', // blue
  'accent-strong': '#1F71AC', // blue, adjusted (3.4:1 as is)
  'sun': '#E0CA88', // yellow mixed with base3
  'mint': '#A9D4C5', // cyan mixed with base3
  'lavender': '#C3BEE1', // violet mixed with base3, spread
  'rose': '#F2A6B6', // magenta mixed with base3, spread
  'surface-muted': '#EEE8D5', // base2, sidebar
  'line': '#CECFC3', // base2 mixed with base1
  'page': '#F6EFDC', // base3 mixed with base2
  'ink': '#073642', // base02
  'ink-soft': '#4D6066', // base01, adjusted
  'panel': '#F6EFDC', // page
  'surface': '#FDF6E3', // base3
  'scrim': '#002B36', // base03
  'selected': '#D9D7C9', // base2 mixed with base1
  'danger': '#C42D2A', // red, adjusted (3.8:1 as is)
  'success': '#606E00', // green, adjusted (2.6:1 as is)
  'warning': '#846400', // yellow, adjusted (2.6:1 as is)
  'info': '#1E6CA4', // blue, adjusted
  'important': '#5D61A9', // violet, adjusted
}

/** Solarized, dark: base2 body text, secondary text a lighter base1. */
export const solarizedDarkColors: ThemePalette = {
  'accent': '#268BD2', // blue
  'accent-strong': '#439AD8', // blue, adjusted (4.1:1 as is)
  'sun': '#4D4F1C', // yellow mixed with base03, spread
  'mint': '#115A5D', // cyan mixed with base03
  'lavender': '#354373', // violet mixed with base03, spread
  'rose': '#582D4F', // magenta mixed with base03, spread
  'surface-muted': '#073642', // base02, sidebar
  'line': '#234A54', // base02 mixed with base01
  'page': '#002B36', // base03
  'ink': '#EEE8D5', // base2
  'ink-soft': '#A3AFAF', // base1, adjusted
  'panel': '#002B36', // base03
  'surface': '#04313C', // base03 mixed with base02
  'scrim': '#000000',
  'selected': '#1B4751', // base02 mixed with base01
  'danger': '#E97F7D', // red, adjusted (2.8:1 as is)
  'success': '#97A826', // green, adjusted (4:1 as is)
  'warning': '#C09B26', // yellow, adjusted (4:1 as is)
  'info': '#5AA7DD', // blue, adjusted
  'important': '#989CD6', // violet, adjusted
}

/**
 * Catppuccin Latte (light): base, mantle and crust surfaces, mauve accent.
 * Latte's text is light for a body color: mixed with a pastel, as the
 * editor does for strings and numbers, it falls under 4.5:1. Body text is
 * therefore a darker "text", and the palette's own "text" is the secondary
 * color.
 */
export const catppuccinLightColors: ThemePalette = {
  'accent': '#8839EF', // mauve
  'accent-strong': '#8738ED', // mauve, adjusted (4.45:1 as is)
  'sun': '#E19833', // yellow mixed with base
  'mint': '#73B766', // green mixed with base
  'lavender': '#91A2FB', // lavender mixed with base
  'rose': '#EB84D0', // pink mixed with base
  'surface-muted': '#DCE0E8', // crust, sidebar
  'line': '#C4C9D4', // surface0, adjusted
  'page': '#E6E9EF', // mantle
  'ink': '#383A4E', // text, adjusted
  'ink-soft': '#4C4F69', // text
  'panel': '#E6E9EF', // mantle
  'surface': '#EFF1F5', // base
  'scrim': '#4C4F69', // text
  'selected': '#C4C9D4', // surface0, adjusted
  'danger': '#C50E36', // red, adjusted (4.1:1 as is)
  'success': '#2D701E', // green, adjusted (2.6:1 as is)
  'warning': '#8A5812', // yellow, adjusted (2:1 as is)
  'info': '#1A5AD8', // blue, adjusted
  'important': '#7E35DE', // mauve, adjusted
}

/** Catppuccin Mocha (dark). */
export const catppuccinDarkColors: ThemePalette = {
  'accent': '#CBA6F7', // mauve
  'accent-strong': '#CBA6F7', // mauve: carries dark (page) text
  'sun': '#5D472C', // yellow mixed with base, spread
  'mint': '#2B5D56', // green mixed with base, spread
  'lavender': '#3F4A74', // lavender mixed with base, spread
  'rose': '#724D62', // pink mixed with base, spread
  'surface-muted': '#282939', // base mixed with surface0, sidebar
  'line': '#45475A', // surface1
  'page': '#11111B', // crust
  'ink': '#CDD6F4', // text
  'ink-soft': '#A6ADC8', // subtext0
  'panel': '#11111B', // crust
  'surface': '#1E1E2E', // base
  'scrim': '#000000',
  'selected': '#3B3D50', // surface0 mixed with surface1
  'danger': '#F38BA8', // red
  'success': '#A6E3A1', // green
  'warning': '#F9E2AF', // yellow
  'info': '#89B4FA', // blue
  'important': '#CBA6F7', // mauve
}

/** Gruvbox, light: every surface and text color is the palette's own. */
export const gruvboxLightColors: ThemePalette = {
  'accent': '#D65D0E', // neutral orange
  'accent-strong': '#AF3A03', // faded orange
  'sun': '#ECC573', // neutral yellow mixed with light0, spread
  'mint': '#ADC79B', // neutral aqua mixed with light0, spread
  'lavender': '#C6AECA', // neutral purple mixed with light0, spread: as is a pink
  'rose': '#EB9C8F', // neutral red mixed with light0, spread
  'surface-muted': '#EBDBB2', // light1, sidebar
  'line': '#D5C4A1', // light2
  'page': '#F2E5BC', // light0 soft
  'ink': '#32302F', // dark0 soft
  'ink-soft': '#504945', // dark2
  'panel': '#F2E5BC', // light0 soft
  'surface': '#FBF1C7', // light0
  'scrim': '#282828', // dark0
  'selected': '#D5C4A1', // light2
  'danger': '#9D0006', // faded red
  'success': '#396B4D', // faded aqua, adjusted (3.9:1 as is)
  'warning': '#86570F', // faded yellow, adjusted (3:1 as is)
  'info': '#076678', // faded blue
  'important': '#8F3F71', // faded purple
}

/** Gruvbox, dark. */
export const gruvboxDarkColors: ThemePalette = {
  'accent': '#FE8019', // bright orange
  'accent-strong': '#FE8019', // bright orange: carries dark (page) text
  'sun': '#6E4E1B', // neutral yellow mixed with dark0, spread
  'mint': '#365847', // neutral aqua mixed with dark0, spread
  'lavender': '#56425A', // neutral purple mixed with dark0, spread
  'rose': '#6A2624', // neutral red mixed with dark0
  'surface-muted': '#32302F', // dark0 soft, sidebar
  'line': '#5B534D', // dark2 mixed with dark3
  'page': '#1D2021', // dark0 hard
  'ink': '#EBDBB2', // light1
  'ink-soft': '#BDAE93', // light3
  'panel': '#1D2021', // dark0 hard
  'surface': '#282828', // dark0
  'scrim': '#000000',
  'selected': '#48423E', // dark1 mixed with dark2
  'danger': '#FC6A59', // bright red, adjusted (3.8:1 as is)
  'success': '#8EC07C', // bright aqua: bright green is a yellow
  'warning': '#FABD2F', // bright yellow
  'info': '#83A598', // bright blue
  'important': '#D3869B', // bright purple
}

export const themePalettes: Readonly<Record<ThemeName, ThemePalette>> = {
  'light': lightColors,
  'dark': darkColors,
  'graphite-light': graphiteLightColors,
  'graphite-dark': graphiteDarkColors,
  'nord-light': nordLightColors,
  'nord-dark': nordDarkColors,
  'solarized-light': solarizedLightColors,
  'solarized-dark': solarizedDarkColors,
  'catppuccin-light': catppuccinLightColors,
  'catppuccin-dark': catppuccinDarkColors,
  'gruvbox-light': gruvboxLightColors,
  'gruvbox-dark': gruvboxDarkColors,
}

/**
 * Roles of the words of a highlighted code block (web/src/markdown/code_theme.ts
 * maps the grammars onto them). Everything else, punctuation included, is
 * `ink`; removed and added lines take `danger` and `success`.
 */
export const codeTokens = [
  'keyword',
  'string',
  'constant',
  'function',
  'type',
  'property',
  'comment',
] as const
export type CodeToken = (typeof codeTokens)[number]
export type CodePalette = Readonly<Record<CodeToken, string>>

/**
 * Colors of the code blocks, theme by theme, from the palette of the theme
 * (same names, authors and licenses: `themeCredits`), close to the roles the
 * palette's own editor themes give them. A code block sits on `surface`, whatever is around
 * it: every color is at 4.5:1 on it, "adjusted" toward black or white, just
 * enough, where the palette's own is not. Calepin light is also at 4.5:1 on
 * `surface-muted`, the background of the code blocks of an exported file.
 */
export const codePalettes: Readonly<Record<ThemeName, CodePalette>> = {
  'light': {
    keyword: '#BE422A', // accent-strong, adjusted (4.4:1 as is)
    string: '#1F7A5C', // the hue of mint
    constant: '#6B4FC0', // the hue of lavender
    function: '#8A5A00', // the hue of sun
    type: '#B3204A', // the hue of rose
    property: '#2A1F14', // ink
    comment: '#6A5A3E', // ink-soft
  },
  'dark': {
    keyword: '#FF8A6E', // accent-strong
    string: '#8FD9BC', // the hue of mint
    constant: '#C9BEF2', // the hue of lavender
    function: '#F6C445', // the hue of sun
    type: '#FF8FA3', // the hue of rose
    property: '#F7EFE1', // ink
    comment: '#CDBB98', // ink-soft
  },
  'graphite-light': {
    keyword: '#7E22CE', // purple-700
    string: '#15803D', // green-700
    constant: '#B45309', // amber-700
    function: '#1D4ED8', // blue-700
    type: '#0F766E', // teal-700
    property: '#BE123C', // rose-700
    comment: '#606060', // ink-soft
  },
  'graphite-dark': {
    keyword: '#C084FC', // purple-400
    string: '#4ADE80', // green-400
    constant: '#FBBF24', // amber-400
    function: '#60A5FA', // blue-400
    type: '#2DD4BF', // teal-400
    property: '#FB7185', // rose-400
    comment: '#A2A2A2', // ink-soft
  },
  'nord-light': {
    keyword: '#547399', // nord10, adjusted (3.8:1 as is)
    string: '#657657', // nord14, adjusted (1.9:1 as is)
    constant: '#856980', // nord15, adjusted (2.7:1 as is)
    function: '#547781', // nord8, adjusted (1.9:1 as is)
    type: '#816423', // nord13, adjusted (1.5:1 as is): nord7 is too close to nord8
    property: '#9A6453', // nord12, adjusted (2.7:1 as is)
    comment: '#4C566A', // nord3
  },
  'nord-dark': {
    keyword: '#8CA9C7', // nord9, adjusted (4.2:1 as is)
    string: '#A3BE8C', // nord14
    constant: '#BD9CB7', // nord15, adjusted (4.0:1 as is)
    function: '#88C0D0', // nord8
    type: '#EBCB8B', // nord13: nord7 is too close to nord8
    property: '#D69783', // nord12, adjusted (4.0:1 as is)
    comment: '#9FA7B6', // nord3 bright, adjusted (2.2:1 as is)
  },
  'solarized-light': {
    keyword: '#687700', // green, adjusted (3.0:1 as is)
    string: '#207C75', // cyan, adjusted (2.9:1 as is)
    constant: '#C8337C', // magenta, adjusted (4.2:1 as is)
    function: '#2073AE', // blue, adjusted (3.4:1 as is)
    type: '#C14715', // orange, adjusted (4.3:1 as is)
    property: '#6368B4', // violet, adjusted (4.1:1 as is)
    comment: '#677171', // base1, adjusted (2.5:1 as is)
  },
  'solarized-dark': {
    keyword: '#8B9E0D', // green, adjusted (4.3:1 as is)
    string: '#33A59C', // cyan, adjusted (4.4:1 as is)
    constant: '#E070A6', // magenta, adjusted (3.1:1 as is)
    function: '#479CD9', // blue, adjusted (3.8:1 as is)
    type: '#D97C55', // orange, adjusted (3.0:1 as is)
    property: '#8C90D1', // violet, adjusted (3.2:1 as is)
    comment: '#88989D', // base01, adjusted (2.6:1 as is)
  },
  'catppuccin-light': {
    keyword: '#8839EF', // mauve
    string: '#317B21', // green, adjusted (3.0:1 as is)
    constant: '#B94908', // peach, adjusted (2.6:1 as is)
    function: '#1D62EB', // blue, adjusted (4.3:1 as is)
    type: '#955F13', // yellow, adjusted (2.3:1 as is)
    property: '#5665BE', // lavender, adjusted (2.8:1 as is)
    comment: '#686B7B', // overlay2, adjusted (3.5:1 as is)
  },
  'catppuccin-dark': {
    keyword: '#CBA6F7', // mauve
    string: '#A6E3A1', // green
    constant: '#FAB387', // peach
    function: '#89B4FA', // blue
    type: '#F9E2AF', // yellow
    property: '#B4BEFE', // lavender
    comment: '#9399B2', // overlay2
  },
  'gruvbox-light': {
    keyword: '#9D0006', // faded red
    string: '#746F0D', // faded green, adjusted (4.3:1 as is)
    constant: '#8F3F71', // faded purple
    function: '#407755', // faded aqua, adjusted (4.4:1 as is)
    type: '#946110', // faded yellow, adjusted (3.3:1 as is)
    property: '#076678', // faded blue
    comment: '#766A5E', // gray, adjusted (3.2:1 as is)
  },
  'gruvbox-dark': {
    keyword: '#FB5844', // bright red, adjusted (4.3:1 as is)
    string: '#B8BB26', // bright green
    constant: '#D3869B', // bright purple
    function: '#8EC07C', // bright aqua
    type: '#FABD2F', // bright yellow
    property: '#83A598', // bright blue
    comment: '#9C8E81', // gray, adjusted (4.0:1 as is)
  },
}

/**
 * Colors of the browser chrome (`<meta name="theme-color">`) for each
 * theme: its page background. The PWA manifest only has one pair and no
 * standard dark field: it keeps the light pair, the reference identity.
 */
export const themeColors = Object.fromEntries(
  themeNames.map((theme) => [
    theme,
    {
      background: themePalettes[theme].page,
      theme: themePalettes[theme].page,
    },
  ])
) as Readonly<Record<ThemeName, { background: string; theme: string }>>

/** A color at `share` over whatever is behind it. */
function translucent(color: string, share: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(share * 100)}%, transparent)`
}

/**
 * `--color-<token>` custom properties of a theme: tints of the statuses,
 * overlays and colors of the code (`--color-code-<token>`) included.
 */
export function themeCssVariables(theme: ThemeName): Record<string, string> {
  const palette = themePalettes[theme]
  return Object.fromEntries([
    ...Object.entries(palette).map(([token, value]) => [`--color-${token}`, value]),
    ...statusTokens.map((status) => [
      `--color-${status}-tint`,
      translucent(palette[status], statusTintShare),
    ]),
    ...Object.entries(overlayColors(appearanceOf(theme))).map(([name, { token, share }]) => [
      `--color-${name}`,
      translucent(palette[token], share),
    ]),
    ...Object.entries(codePalettes[theme]).map(([token, value]) => [
      `--color-code-${token}`,
      value,
    ]),
  ])
}

/**
 * Butter of the tile the standard logo stands on: always the reference value,
 * since the dark theme's own `surface-muted` is a brown.
 */
export const logoTileColor = lightColors['surface-muted']

/**
 * Whether the logo stands on its butter tile (brand brief, section 3): in dark
 * Calepin only, whose brown grounds suit neither version of the logo. The
 * optional themes show it straight on their own grounds.
 */
export function hasLogoTile(theme: ThemeName): boolean {
  return theme === 'dark'
}

/**
 * CSS custom properties for every token (light theme), fonts and radii,
 * consumed by the web app's Tailwind theme.
 */
export function brandCssVariables(): Record<string, string> {
  const vars: Record<string, string> = themeCssVariables('light')
  vars['--color-logo-tile'] = logoTileColor
  vars['--font-display'] = fontStacks.display
  vars['--font-body'] = fontStacks.body
  vars['--font-mono'] = fontStacks.mono
  for (const [name, value] of Object.entries(radii)) {
    vars[`--radius-${name}`] = value
  }
  vars['--text-sm'] = density.textUi
  vars['--text-sm--line-height'] = density.leadingUi
  vars['--default-border-width'] = density.borderWidth
  return vars
}
