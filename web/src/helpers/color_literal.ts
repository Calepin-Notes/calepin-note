/**
 * Inline code holding a color value (`#E8573A`, `rgb(…)`, `hsl(…)`) gets a
 * swatch in the preview (SPEC §8.3).
 */
const hex = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const functional = /^(?:rgba?|hsla?)\(\s*[-\d.%]+(?:deg|turn|rad)?(?:\s*[,\s/]\s*[-\d.%]+){2,3}\s*\)$/i

/** The color to show for a piece of inline code, or `null`. */
export function colorLiteral(code: string): string | null {
  const value = code.trim()
  return hex.test(value) || functional.test(value) ? value : null
}
