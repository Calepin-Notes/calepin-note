/**
 * HTML of a code block's content: one `<span class="line">` per line, so
 * the preview can number lines with a CSS counter (SPEC §8.3).
 */
export interface CodeToken {
  content: string
  color?: string
  /** Color on the dark theme, switched in by the style sheet (`--shiki-dark`). */
  darkColor?: string
  /** Bit flags: 1 italic, 2 bold, 4 underline. */
  fontStyle?: number
}

/** A token highlighted with a light and a dark theme (Shiki's `variants`). */
export interface DualThemeToken {
  content: string
  variants: Record<string, { color?: string; fontStyle?: number }>
}

/**
 * The light variant's color and style, plus the dark variant's color. A
 * font style left unset (negative) counts as none.
 */
export function fromDualTheme(token: DualThemeToken): CodeToken {
  const light = token.variants.light ?? {}
  return {
    content: token.content,
    color: light.color,
    darkColor: token.variants.dark?.color,
    fontStyle: Math.max(light.fontStyle ?? 0, 0),
  }
}

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => entities[char] ?? char)
}

/** Lines of code without trailing newline. */
function codeLines(code: string): string[] {
  return code.replace(/\n$/, '').split('\n')
}

export function plainCodeHtml(code: string): string {
  return codeLines(code)
    .map((line) => `<span class="line">${escapeHtml(line)}</span>`)
    .join('\n')
}

const safeColor = /^#[0-9a-f]{3,8}$/i

/** Only `#hex` colors reach the style attribute: nothing else can be injected. */
function isSafeColor(color: string | undefined): color is string {
  return color !== undefined && safeColor.test(color)
}

function tokenStyle(token: CodeToken): string {
  const flags = token.fontStyle ?? 0
  return [
    isSafeColor(token.color) ? `color:${token.color}` : '',
    isSafeColor(token.darkColor) ? `--shiki-dark:${token.darkColor}` : '',
    flags & 1 ? 'font-style:italic' : '',
    flags & 2 ? 'font-weight:bold' : '',
    flags & 4 ? 'text-decoration:underline' : '',
  ]
    .filter(Boolean)
    .join(';')
}

function tokenHtml(token: CodeToken): string {
  const style = tokenStyle(token)
  const text = escapeHtml(token.content)
  return style ? `<span style="${style}">${text}</span>` : text
}

export function tokensToHtml(lines: readonly (readonly CodeToken[])[]): string {
  return lines.map((tokens) => `<span class="line">${tokens.map(tokenHtml).join('')}</span>`).join('\n')
}
