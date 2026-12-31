/**
 * WCAG 2 contrast between two colors (https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio),
 * used to check that every theme palette keeps the brief's contrasts.
 */

const hexColor = /^#[0-9a-f]{6}$/i

/** Linear value of one sRGB channel (0 to 1). */
function linearChannel(value: number): number {
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

/** Relative luminance of a `#RRGGBB` color, from 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  if (!hexColor.test(hex)) throw new Error(`Not a #RRGGBB color: ${hex}`)
  const [red, green, blue] = [1, 3, 5].map((start) =>
    linearChannel(Number.parseInt(hex.slice(start, start + 2), 16) / 255)
  )
  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0)
}

/** Contrast ratio of two `#RRGGBB` colors, from 1 to 21, whatever their order. */
export function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a
  )
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}
