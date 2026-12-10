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
  name: "Calepin Notes",
  /** Short name for home screens and narrow places. */
  shortName: "Calepin",
  /** Machine-friendly identifier (cookies, storage keys, MCP server name). */
  slug: "calepin-notes",
  /** Name advertised by the MCP server. */
  mcpServerName: "calepin-notes",
  /** Custom URL scheme used by the desktop app (calepin://note/<id>). */
  urlScheme: "calepin",
  /** Production domain. Runtime URLs come from APP_URL; this is the default. */
  domain: "calepin-notes.app",
  /** Default sender for transactional e-mails. */
  mailFrom: {
    address: "no-reply@calepin-notes.app",
    name: "Calepin Notes",
  },
  /** Provisional tagline, per locale. */
  tagline: {
    fr: "Vos notes Markdown, partout, même hors ligne.",
    en: "Your Markdown notes, everywhere, even offline.",
  },
} as const;

/**
 * Color tokens (see docs/brand-brief.md). Coral is reserved for actions and
 * selection; small light text must sit on coral-deep, never on coral.
 */
export const colors = {
  coral: "#E8573A",
  "coral-deep": "#C4442B",
  sun: "#F6C445",
  mint: "#8FD9BC",
  lavender: "#C9BEF2",
  rose: "#F6CAD6",
  butter: "#FCF1CC",
  outline: "#F5DF9B",
  cream: "#FFFBF2",
  cocoa: "#2A1F14",
  "cocoa-soft": "#6A5A3E",
} as const;

export type ColorToken = keyof typeof colors;

/** Pastels used to classify notebooks and tags. */
export const pastelTokens = [
  "mint",
  "lavender",
  "rose",
  "sun",
] as const satisfies readonly ColorToken[];
export type PastelToken = (typeof pastelTokens)[number];

/** Self-hosted font families (never loaded from a CDN). */
export const fonts = {
  display: { family: "Nunito", weights: [800, 900] },
  body: { family: "Inter", weights: [400, 500, 600] },
  mono: { family: "JetBrains Mono", weights: [400, 500] },
} as const;

export const fontStacks = {
  display: `"${fonts.display.family}", system-ui, sans-serif`,
  body: `"${fonts.body.family}", system-ui, sans-serif`,
  mono: `"${fonts.mono.family}", ui-monospace, monospace`,
} as const;

/**
 * Corner radii. The interface is dense (SPEC §8 bis): 7px for controls, 12px
 * for the larger blocks.
 */
export const radii = {
  card: "12px",
  control: "7px",
  tile: "6px",
  code: "7px",
  pill: "999px",
} as const;

/**
 * Density of the interface (SPEC §8 bis): 14px text on a 20px line, 1px
 * borders. Touch screens keep 44px targets (handled in the components).
 */
export const density = {
  textUi: "0.875rem",
  leadingUi: "1.4286",
  borderWidth: "1px",
} as const;

/**
 * Color themes of the apps (SPEC §8 bis). Two families, each in light and
 * dark: Calepin, the reference identity (`light`, `dark`), and Graphite,
 * the optional neutral theme (`graphite-light`, `graphite-dark`).
 */
export const themeNames = [
  "light",
  "dark",
  "graphite-light",
  "graphite-dark",
] as const;
export type ThemeName = (typeof themeNames)[number];

export const themeFamilies = ["calepin", "graphite"] as const;
export type ThemeFamily = (typeof themeFamilies)[number];

export type ThemeAppearance = "light" | "dark";

/** Whether each theme is light or dark (color scheme, code, diagrams, logo). */
export const themeAppearance: Readonly<Record<ThemeName, ThemeAppearance>> = {
  light: "light",
  dark: "dark",
  "graphite-light": "light",
  "graphite-dark": "dark",
};

export function isDarkTheme(theme: ThemeName): boolean {
  return themeAppearance[theme] === "dark";
}

/** The theme of a family for an appearance. */
export function themeOf(
  family: ThemeFamily,
  appearance: ThemeAppearance,
): ThemeName {
  return family === "calepin" ? appearance : `graphite-${appearance}`;
}

/** The family a theme belongs to. */
export function themeFamilyOf(theme: ThemeName): ThemeFamily {
  return theme.startsWith("graphite-") ? "graphite" : "calepin";
}

/**
 * Tokens a theme defines: the brand colors, plus `white` (cards, fields,
 * menus), `scrim` (the veil behind dialogs) and `selected` (the background
 * of the selected row in the sidebar and the note list), which only themes
 * need.
 */
export type ThemeToken = ColorToken | "white" | "scrim" | "selected";
export type ThemePalette = Readonly<Record<ThemeToken, string>>;

/** The reference identity, as designed in the brief. */
export const lightColors: ThemePalette = {
  ...colors,
  white: "#FFFFFF",
  scrim: colors.cocoa,
  selected: colors.outline,
};

/**
 * Dark mode derived from the tokens (SPEC §8.9, §8 bis): same token names,
 * warm cocoa-based surfaces (never pure black), light cocoa text, deep
 * pastels that light text sits on, and a lighter coral so that accents stay
 * legible. `coral-deep` is light here: as a fill it carries `cream` text,
 * which turns dark, so the pair keeps its contrast.
 */
export const darkColors: ThemePalette = {
  coral: "#F06A4B",
  "coral-deep": "#FF8A6E",
  sun: "#6B5418",
  mint: "#22533F",
  lavender: "#463C74",
  rose: "#6B3343",
  butter: "#2E2519",
  outline: "#5A4728",
  cream: "#1E1812",
  cocoa: "#F7EFE1",
  "cocoa-soft": "#CDBB98",
  white: "#2A221A",
  scrim: "#0F0B07",
  selected: "#4A3B22",
};

/**
 * Graphite, light: neutral grays and one blue accent. The values are those
 * of the Tailwind CSS palette (MIT) as Inkdrop's default theme uses them
 * (SPEC §8): each token takes the role of the matching Inkdrop variable.
 * Translucent text (87% and 60% black) is flattened on the page, and the
 * selection is one step lighter so that muted text keeps 4.5:1 on it.
 */
export const graphiteLightColors: ThemePalette = {
  coral: "#3B82F6", // blue-500, primary color
  "coral-deep": "#1D4ED8", // blue-700, active primary
  sun: "#FDE68A", // amber-200
  mint: "#BBF7D0", // green-200
  lavender: "#DDD6FE", // violet-200
  rose: "#FECDD3", // rose-200
  butter: "#F3F4F6", // gray-100, sidebar
  outline: "#D9D9D9", // neutral-900 at 15% on white, borders
  cream: "#FAFAF9", // stone-50, page and note list
  cocoa: "#212121", // black at 87%
  "cocoa-soft": "#666666", // black at 60%
  white: "#FFFFFF", // editor, fields, menus
  scrim: "#000000",
  selected: "#E2E8F0", // slate-200
};

/** Graphite, dark: same roles on the neutral-900/950 surfaces. */
export const graphiteDarkColors: ThemePalette = {
  coral: "#60A5FA", // blue-400
  "coral-deep": "#93C5FD", // blue-300: carries dark (cream) text
  sun: "#78350F", // amber-900
  mint: "#14532D", // green-900
  lavender: "#4C1D95", // violet-900
  rose: "#881337", // rose-900
  butter: "#171717", // neutral-900, sidebar
  outline: "#262626", // neutral-100 at 10% on neutral-950
  cream: "#121212", // between neutral-900 and 950, note list
  cocoa: "#DEDEDE", // neutral-50 at 87%
  "cocoa-soft": "#9B9B9B", // neutral-50 at 60%
  white: "#0A0A0A", // neutral-950, editor
  scrim: "#000000",
  selected: "#1E293B", // slate-800
};

export const themePalettes: Readonly<Record<ThemeName, ThemePalette>> = {
  light: lightColors,
  dark: darkColors,
  "graphite-light": graphiteLightColors,
  "graphite-dark": graphiteDarkColors,
};

/**
 * Colors of the browser chrome (`<meta name="theme-color">`) for each
 * theme. The PWA manifest only has one pair and no standard dark field: it
 * keeps the light pair, the reference identity.
 */
export const themeColors: Readonly<
  Record<ThemeName, { background: string; theme: string }>
> = {
  light: { background: lightColors.cream, theme: lightColors.cream },
  dark: { background: darkColors.cream, theme: darkColors.cream },
  "graphite-light": {
    background: graphiteLightColors.cream,
    theme: graphiteLightColors.cream,
  },
  "graphite-dark": {
    background: graphiteDarkColors.cream,
    theme: graphiteDarkColors.cream,
  },
};

/** `--color-<token>` custom properties of a theme. */
export function themeCssVariables(theme: ThemeName): Record<string, string> {
  return Object.fromEntries(
    Object.entries(themePalettes[theme]).map(([token, value]) => [
      `--color-${token}`,
      value,
    ]),
  );
}

/**
 * CSS custom properties for every token (light theme), fonts and radii,
 * consumed by the web app's Tailwind theme.
 */
export function brandCssVariables(): Record<string, string> {
  const vars: Record<string, string> = themeCssVariables("light");
  vars["--font-display"] = fontStacks.display;
  vars["--font-body"] = fontStacks.body;
  vars["--font-mono"] = fontStacks.mono;
  for (const [name, value] of Object.entries(radii)) {
    vars[`--radius-${name}`] = value;
  }
  vars["--text-ui"] = density.textUi;
  vars["--text-ui--line-height"] = density.leadingUi;
  vars["--leading-ui"] = density.leadingUi;
  vars["--default-border-width"] = density.borderWidth;
  return vars;
}
