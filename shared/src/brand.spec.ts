import { describe, expect, test } from "vitest";
import {
  alertTokens,
  brand,
  brandCssVariables,
  codePalettes,
  codeTokens,
  colors,
  darkColors,
  defaultThemeFamily,
  density,
  graphiteDarkColors,
  graphiteLightColors,
  hasLogoTile,
  appearanceOf,
  isDarkTheme,
  isThemeFamily,
  lightColors,
  logoTileColor,
  overlayColors,
  overlayNames,
  pastelTokens,
  statusTintShare,
  statusTokens,
  themeColors,
  themeCredits,
  themeCssVariables,
  themeNames,
  themeFamilies,
  themeFamilyOf,
  themeOf,
  themePalettes,
  type PastelToken,
  type ThemePalette,
} from "./brand.js";
import { contrastRatio, relativeLuminance } from "./helpers/contrast.js";

/** `color-mix(in srgb, <color> <share>, <base>)`, as the browser computes it. */
function mixHex(color: string, base: string, share: number): string {
  const channels = (hex: string) =>
    [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  const mixed = channels(color).map((value, index) =>
    Math.round(value * share + (channels(base)[index] ?? 0) * (1 - share)),
  );
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Distance between two colors as the eye sees them (OKLab): about 0.02 is the smallest visible step. */
function colorDistance(first: string, second: string): number {
  const oklab = (hex: string): number[] => {
    const [red = 0, green = 0, blue = 0] = [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((part) =>
        part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
      );
    const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
    const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
    const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
    return [
      0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
      1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
      0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
    ];
  };
  const other = oklab(second);
  return Math.hypot(...oklab(first).map((part, index) => part - (other[index] ?? 0)));
}

/** Hue of a `#RRGGBB` color, in degrees. */
function hueOf(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
    parseInt(hex.slice(start, start + 2), 16),
  );
  const max = Math.max(red, green, blue);
  const range = max - Math.min(red, green, blue);
  if (range === 0) return 0;
  const sixth =
    max === red
      ? (green - blue) / range
      : max === green
        ? (blue - red) / range + 2
        : (red - green) / range + 4;
  return (sixth * 60 + 360) % 360;
}

describe("brand", () => {
  test("serves the app on a subdomain of the marketing site", () => {
    expect(brand.appDomain).toBe(`app.${brand.domain}`);
  });

  test("uses the registered domain for the site and for the e-mail sender", () => {
    expect(brand.domain).toBe("calepinnotes.com");
    expect(brand.mailFrom.address).toBe(`no-reply@${brand.domain}`);
  });

  test("names each desktop download after its system, without spaces", () => {
    expect(brand.desktopDownloads.macos).toMatch(/^[\w.-]+\.dmg$/);
    expect(brand.desktopDownloads.macosIntel).toMatch(/^[\w.-]+\.dmg$/);
    expect(brand.desktopDownloads.macosIntel).not.toBe(
      brand.desktopDownloads.macos,
    );
    expect(brand.desktopDownloads.windows).toMatch(/^[\w.-]+\.exe$/);
    expect(brand.desktopDownloads.appImage).toMatch(/^[\w.-]+\.AppImage$/);
    expect(brand.desktopDownloads.deb).toMatch(/^[\w.-]+\.deb$/);
    expect(brand.repository).toMatch(/^[\w.-]+\/[\w.-]+$/);
  });

  test("gives the oldest macOS of the desktop app as a version number", () => {
    expect(brand.desktopMinimumSystemVersion).toMatch(/^\d+\.\d+$/);
  });

  test("exposes a name and a tagline for every locale", () => {
    expect(brand.name.length).toBeGreaterThan(0);
    expect(brand.tagline.fr.length).toBeGreaterThan(0);
    expect(brand.tagline.en.length).toBeGreaterThan(0);
  });

  test("declares a desktop bundle identifier in reverse-domain form", () => {
    expect(brand.desktopIdentifier).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/);
    // macOS reads a trailing ".app" as an application bundle.
    expect(brand.desktopIdentifier.endsWith(".app")).toBe(false);
  });

  test("declares every color of every theme as a 6-digit hex value", () => {
    const values = [colors, ...Object.values(themePalettes)].flatMap(
      (palette) => Object.values(palette),
    );
    expect(values.every((value) => /^#[0-9A-F]{6}$/.test(value))).toBe(true);
  });

  test("defines the same tokens in every theme, brand colors included", () => {
    for (const palette of Object.values(themePalettes)) {
      expect(Object.keys(palette).sort()).toEqual(
        Object.keys(lightColors).sort(),
      );
    }
    expect(Object.keys(colors).every((token) => token in darkColors)).toBe(
      true,
    );
  });

  test("keeps the brand colors as the light theme", () => {
    expect(lightColors).toMatchObject(colors);
    expect(themePalettes.light).toBe(lightColors);
    expect(themePalettes.dark).toBe(darkColors);
    expect(themePalettes["graphite-light"]).toBe(graphiteLightColors);
    expect(themePalettes["graphite-dark"]).toBe(graphiteDarkColors);
  });

  test("tells the dark themes apart from the light ones", () => {
    expect(themeNames.filter(isDarkTheme)).toEqual([
      "dark",
      "graphite-dark",
      "nord-dark",
      "solarized-dark",
      "catppuccin-dark",
      "gruvbox-dark",
    ]);
  });

  test("gives every family a light and a dark theme", () => {
    for (const family of themeFamilies) {
      expect(isDarkTheme(themeOf(family, "light"))).toBe(false);
      expect(isDarkTheme(themeOf(family, "dark"))).toBe(true);
    }
    expect(themeOf("calepin", "dark")).toBe("dark");
    expect(themeOf("graphite", "light")).toBe("graphite-light");
  });

  test("finds the family of every theme", () => {
    expect(themeNames.map(themeFamilyOf)).toEqual(
      themeFamilies.flatMap((family) => [family, family]),
    );
    expect(themeFamilyOf("nord-dark")).toBe("nord");
  });

  test("keeps Calepin first and as the default family", () => {
    expect(themeFamilies[0]).toBe("calepin");
    expect(defaultThemeFamily).toBe("calepin");
  });

  test("recognizes the theme families among arbitrary values", () => {
    expect(themeFamilies.every(isThemeFamily)).toBe(true);
    expect([null, undefined, "", "light", "Nord", 3].some(isThemeFamily)).toBe(
      false,
    );
  });

  test("has a palette for every theme and none besides", () => {
    expect(Object.keys(themePalettes).sort()).toEqual([...themeNames].sort());
  });

  test("records the license and the source of every borrowed palette", () => {
    const borrowed = themeFamilies.filter((family) => family !== "calepin");
    expect(Object.keys(themeCredits).sort()).toEqual([...borrowed].sort());
    for (const credit of Object.values(themeCredits)) {
      expect(credit.license).toBe("MIT");
      expect(credit.name).not.toBe("");
      expect(credit.author).not.toBe("");
      expect(credit.url).toMatch(/^https:\/\/github\.com\//);
    }
  });

  test("emits the density tokens (14px text on a 20px line, 1px borders)", () => {
    const vars = brandCssVariables();
    expect(vars["--text-sm"]).toBe(density.textUi);
    expect(vars["--text-sm--line-height"]).toBe(density.leadingUi);
    expect(vars["--default-border-width"]).toBe("1px");
    expect(vars["--radius-control"]).toBe("7px");
  });

  test("puts the logo on the deep coral of the reference palette, in dark Calepin only", () => {
    expect(logoTileColor).toBe(lightColors["accent-strong"]);
    expect(brandCssVariables()["--color-logo-tile"]).toBe(logoTileColor);
    expect(themeNames.filter(hasLogoTile)).toEqual(["dark"]);
    // No theme redefines it: the tile keeps its color when the page turns dark.
    for (const theme of themeNames) {
      expect(themeCssVariables(theme)).not.toHaveProperty("--color-logo-tile");
    }
  });

  test("emits a CSS variable for every light token, surface and scrim included", () => {
    const vars = brandCssVariables();
    expect(
      Object.entries(lightColors).every(
        ([token, hex]) => vars[`--color-${token}`] === hex,
      ),
    ).toBe(true);
    expect(vars["--color-surface"]).toBe("#FFFFFF");
  });

  test("emits the dark variables from the dark palette", () => {
    const vars = themeCssVariables("dark");
    expect(Object.keys(vars)).toHaveLength(
      Object.keys(darkColors).length +
        statusTokens.length +
        overlayNames.length +
        codeTokens.length,
    );
    expect(vars["--color-page"]).toBe(darkColors.page);
  });

  test("derives the tint of each status from its color, theme by theme", () => {
    for (const theme of themeNames) {
      for (const status of statusTokens) {
        expect(themeCssVariables(theme)[`--color-${status}-tint`]).toBe(
          `color-mix(in srgb, ${themePalettes[theme][status]} 16%, transparent)`,
        );
      }
    }
  });

  test("emits the overlays of each theme, with a thicker veil in the dark ones", () => {
    expect(themeCssVariables("light")).toMatchObject({
      "--color-control": "color-mix(in srgb, #6A5A3E 75%, transparent)",
      "--color-hover": "color-mix(in srgb, #2A1F14 5%, transparent)",
      "--color-veil": "color-mix(in srgb, #2A1F14 40%, transparent)",
    });
    expect(themeCssVariables("nord-dark")["--color-veil"]).toBe(
      "color-mix(in srgb, #000000 70%, transparent)",
    );
  });

  test("emits the colors of the code of each theme", () => {
    for (const theme of themeNames) {
      expect(Object.keys(codePalettes[theme])).toEqual([...codeTokens]);
      for (const token of codeTokens) {
        expect(codePalettes[theme][token]).toMatch(/^#[0-9A-F]{6}$/);
        expect(themeCssVariables(theme)[`--color-code-${token}`]).toBe(
          codePalettes[theme][token],
        );
      }
    }
  });

  test("keeps the code of exported files at 4.5:1 on its background, surface-muted", () => {
    const { danger, success, ink, "surface-muted": background } = lightColors;
    const ratios = [...Object.values(codePalettes.light), danger, success, ink].map(
      (color) => contrastRatio(color, background),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  });

  test("takes the browser chrome color of each theme from its page background", () => {
    for (const theme of themeNames) {
      expect(themeColors[theme]).toEqual({
        background: themePalettes[theme].page,
        theme: themePalettes[theme].page,
      });
    }
  });

  test("confirms small light text on accent is not accessible in the light theme", () => {
    expect(contrastRatio(colors.page, colors.accent)).toBeLessThan(4.5);
  });

  test("keeps accent-strong text at 4.5:1 on surface-muted in the dark theme", () => {
    // The light brand pair is 4.42:1, a known limit of the reference identity.
    expect(
      contrastRatio(darkColors["accent-strong"], darkColors["surface-muted"]),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

/** Contrasts of the brief (4.5:1 for text, 3:1 for UI shapes), for each theme. */
describe.each(themeNames)("%s theme contrast", (theme) => {
  const palette: ThemePalette = themePalettes[theme];
  const dark = isDarkTheme(theme);
  const surfaces = ["page", "panel", "surface", "surface-muted"] as const;
  const overlays = overlayColors(appearanceOf(theme));
  const step = (first: string, second: string) => contrastRatio(first, second);
  /** An overlay as painted on a color. */
  const over = (name: keyof typeof overlays, behind: string) =>
    mixHex(palette[overlays[name].token], behind, overlays[name].share);

  // Sidebar, note list (panel), editor (surface): issue #315.
  test("keeps a step between the three columns", () => {
    expect(step(palette["surface-muted"], palette.panel)).toBeGreaterThanOrEqual(1.05);
    expect(step(palette.panel, palette.surface)).toBeGreaterThanOrEqual(1.05);
    expect(step(palette["surface-muted"], palette.surface)).toBeGreaterThanOrEqual(1.05);
  });

  test("stacks the surfaces in the order of its appearance, `surface` above the page", () => {
    const order = dark
      ? (["panel", "surface", "surface-muted"] as const)
      : (["surface-muted", "panel", "surface"] as const);
    const lightness = order.map((token) => relativeLuminance(palette[token]));
    expect(lightness).toEqual([...lightness].sort((a, b) => a - b));
    // Calepin's page is 1.03:1 from its white surface; the note list has its own tone.
    expect(relativeLuminance(palette.surface)).toBeGreaterThan(
      relativeLuminance(palette.page),
    );
    expect(step(palette.page, palette.surface)).toBeGreaterThanOrEqual(
      theme === "light" ? 1.03 : 1.05,
    );
  });

  test("shows the row under the cursor on every surface, text included", () => {
    for (const surface of surfaces) {
      const hovered = over("hover", palette[surface]);
      expect(step(hovered, palette[surface])).toBeGreaterThanOrEqual(1.07);
      expect(contrastRatio(palette.ink, hovered)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(palette["ink-soft"], hovered),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(palette["accent-strong"], hovered),
      ).toBeGreaterThanOrEqual(3);
    }
    // Destructive items of a menu.
    expect(
      contrastRatio(palette.danger, over("hover", palette.surface)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  test("tells the selected row from the others, the one under the cursor included", () => {
    for (const surface of ["surface-muted", "panel"] as const) {
      expect(step(palette.selected, palette[surface])).toBeGreaterThanOrEqual(
        1.15,
      );
      expect(
        step(palette.selected, over("hover", palette[surface])),
      ).toBeGreaterThanOrEqual(1.05);
    }
  });

  // ink and ink-soft keep 4.5:1 on it, and accent-strong 3:1: tests of the selected row, below.
  test("shows the text selected in the editor", () => {
    expect(step(palette.selected, palette.surface)).toBeGreaterThanOrEqual(1.25);
  });

  test("veils what is behind a dialog", () => {
    const page = over("veil", palette.page);
    const text = over("veil", palette.ink);
    if (dark) expect(contrastRatio(text, page)).toBeLessThan(3);
    else expect(step(page, palette.page)).toBeGreaterThanOrEqual(1.8);
  });

  test.each(["ink", "ink-soft"] as const)(
    "keeps %s text at 4.5:1 on every surface",
    (text) => {
      const ratios = surfaces.map((surface) =>
        contrastRatio(palette[text], palette[surface]),
      );
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
    },
  );

  // Every placeholder is ink-soft (web/src/styles/main.css): on fields, and on panels where a field is transparent.
  test("keeps placeholders at 4.5:1 on every surface a field sits on", () => {
    const ratios = surfaces.map((surface) =>
      contrastRatio(palette["ink-soft"], palette[surface]),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  });

  test("keeps accent-strong text at 4.5:1 on the page and on cards", () => {
    const ratios = (["page", "panel", "surface"] as const).map((surface) =>
      contrastRatio(palette["accent-strong"], palette[surface]),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  });

  // Accent text only sits on the page and on cards. Elsewhere it gives way to ink: rows
  // under the cursor (surface-muted), highlights, table heads, inline code and alerts of a note.
  test("keeps ink text at 4.5:1 on highlights and alerts", () => {
    const ratios = (["page", "surface"] as const).flatMap((surface) => [
      ...[0.45, 0.5, 0.55, 0.6].map((share) =>
        contrastRatio(
          palette.ink,
          mixHex(palette.sun, palette[surface], share),
        ),
      ),
      ...Object.values(alertTokens).map((token) =>
        contrastRatio(palette.ink, mixHex(palette[token], palette[surface], statusTintShare)),
      ),
    ]);
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  });

  test("keeps the left bar of the alerts at 3:1 on the page and on cards", () => {
    const ratios = (["page", "surface"] as const).flatMap((surface) =>
      Object.values(alertTokens).map((token) =>
        contrastRatio(palette[token], palette[surface]),
      ),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(3);
  });

  // The sober palettes (Nord, Solarized) sit just above.
  test("gives each kind of alert a color of its own", () => {
    const bars = Object.values(alertTokens).map((token) => palette[token]);
    const steps = bars.flatMap((bar, index) =>
      bars.slice(index + 1).map((other) => colorDistance(bar, other)),
    );
    expect(steps).toHaveLength(10);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0.06);
  });

  test("keeps the hue of the notes, blue, and of the important alerts, violet", () => {
    // From the blue-green of Gruvbox to the pink of its purple.
    expect(hueOf(palette.info)).toBeGreaterThanOrEqual(155);
    expect(hueOf(palette.info)).toBeLessThanOrEqual(225);
    expect(hueOf(palette.important)).toBeGreaterThanOrEqual(230);
    expect(hueOf(palette.important)).toBeLessThanOrEqual(345);
  });

  test("keeps accent-strong at 3:1 or more on surface-muted (icons)", () => {
    expect(
      contrastRatio(palette["accent-strong"], palette["surface-muted"]),
    ).toBeGreaterThanOrEqual(3);
  });

  // Notebooks, tags and statuses of notes are told apart by them: issue #300. Calepin's own
  // closest pair, lavender and rose, is 0.087 apart; no theme does worse.
  test("tells the four pastels apart", () => {
    const steps = pastelTokens.flatMap((pastel, index) =>
      pastelTokens
        .slice(index + 1)
        .map((other) => ({
          pair: `${pastel} / ${other}`,
          distance: colorDistance(palette[pastel], palette[other]),
        })),
    );
    expect(steps).toHaveLength(6);
    expect(steps.filter(({ distance }) => distance < 0.085)).toEqual([]);
  });

  // Their names are stored with the tags, and agents choose a color by its name.
  test("keeps each pastel in the hues of its name", () => {
    const hues = {
      mint: [80, 185],
      lavender: [220, 295],
      rose: [310, 370],
      sun: [20, 65],
    } as const satisfies Record<PastelToken, readonly [number, number]>;
    const outside = pastelTokens.filter((pastel) => {
      const [from, to] = hues[pastel];
      return (hueOf(palette[pastel]) - from + 360) % 360 > to - from;
    });
    expect(outside).toEqual([]);
  });

  test("keeps ink text at 4.5:1 on every pastel", () => {
    const ratios = pastelTokens.map((pastel) =>
      contrastRatio(palette.ink, palette[pastel]),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(statusTokens)(
    "keeps %s text at 4.5:1 on every surface",
    (status) => {
      const ratios = surfaces.map((surface) =>
        contrastRatio(palette[status], palette[surface]),
      );
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
    },
  );

  // Alerts, badges and diff lines: ink text, with the status in the icon and the border.
  test.each(statusTokens)(
    "keeps ink text at 4.5:1 and the icon at 3:1 on the %s tint",
    (status) => {
      const tints = surfaces.map((surface) =>
        mixHex(palette[status], palette[surface], statusTintShare),
      );
      const text = tints.map((tint) => contrastRatio(palette.ink, tint));
      const icon = tints.map((tint) => contrastRatio(palette[status], tint));
      expect(Math.min(...text)).toBeGreaterThanOrEqual(4.5);
      expect(Math.min(...icon)).toBeGreaterThanOrEqual(3);
    },
  );

  test.each(statusTokens)(
    "keeps the %s icon at 3:1 on the selected row",
    (status) => {
      expect(
        contrastRatio(palette[status], palette.selected),
      ).toBeGreaterThanOrEqual(3);
    },
  );

  // The block has its own background, `surface` (web/src/styles/main.css): issue #129.
  test("keeps every color of the code at 4.5:1 on a code block", () => {
    const low = Object.entries({
      ...codePalettes[theme],
      deleted: palette.danger,
      inserted: palette.success,
    }).filter(([, color]) => contrastRatio(color, palette.surface) < 4.5);
    expect(low).toEqual([]);
  });

  // Comments are in italics besides: they may come closer.
  test("tells the colors of the code apart", () => {
    const words = codeTokens.filter((token) => token !== "comment");
    const close = words.flatMap((token, index) =>
      words
        .slice(index + 1)
        .filter(
          (other) =>
            colorDistance(
              codePalettes[theme][token],
              codePalettes[theme][other],
            ) < 0.04,
        )
        .map((other) => `${token} / ${other}`),
    );
    expect(close).toEqual([]);
  });

  test("tells the statuses apart from the accent", () => {
    for (const status of statusTokens) {
      expect([palette.accent, palette["accent-strong"]]).not.toContain(
        palette[status],
      );
    }
  });

  test("keeps the hue of each status: red, green and amber", () => {
    // Raspberry (340°) to red (10°).
    expect((hueOf(palette.danger) + 20) % 360).toBeLessThanOrEqual(30);
    expect(hueOf(palette.success)).toBeGreaterThanOrEqual(60);
    expect(hueOf(palette.success)).toBeLessThanOrEqual(170);
    expect(hueOf(palette.warning)).toBeGreaterThanOrEqual(25);
    expect(hueOf(palette.warning)).toBeLessThanOrEqual(50);
  });

  test("keeps page text at 4.5:1 on accent-strong (primary buttons)", () => {
    expect(
      contrastRatio(palette.page, palette["accent-strong"]),
    ).toBeGreaterThanOrEqual(4.5);
  });

  test.each(["ink", "ink-soft"] as const)(
    "keeps %s text at 4.5:1 on the selected row",
    (text) => {
      expect(
        contrastRatio(palette[text], palette.selected),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  test("keeps accent-strong at 3:1 or more on the selected row (icons)", () => {
    expect(
      contrastRatio(palette["accent-strong"], palette.selected),
    ).toBeGreaterThanOrEqual(3);
  });

  // The editor colors strings and numbers with a pastel mixed into the text color.
  test.each([
    ["mint", 0.35],
    ["lavender", 0.4],
  ] as const)(
    "keeps the editor's %s syntax tint at 4.5:1 on the editor and the page",
    (pastel, share) => {
      const tint = mixHex(palette[pastel], palette.ink, share);
      const ratios = (["surface", "page"] as const).map((surface) =>
        contrastRatio(tint, palette[surface]),
      );
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
    },
  );

  // Fields, secondary buttons and other controls: the border alone draws them where their fill is the surface's.
  test("keeps the border of fields and controls at 3:1 on every surface", () => {
    const ratios = surfaces.map((surface) =>
      contrastRatio(over("control", palette[surface]), palette[surface]),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(3);
  });

  test("keeps accent at 3:1 against the page (selection)", () => {
    expect(contrastRatio(palette.accent, palette.page)).toBeGreaterThanOrEqual(
      3,
    );
  });

  // Opaque accent-strong, in the app and on the site (web/src/styles/main.css, site/src/styles/global.css).
  test("keeps the focus ring at 3:1 on every surface it is drawn on", () => {
    const ratios = ([...surfaces, "selected"] as const).map((surface) =>
      contrastRatio(palette["accent-strong"], palette[surface]),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(3);
  });

  test("keeps the focus ring at 3:1 on the site's closing band, accent-strong", () => {
    expect(
      contrastRatio(palette.page, palette["accent-strong"]),
    ).toBeGreaterThanOrEqual(3);
  });
});
