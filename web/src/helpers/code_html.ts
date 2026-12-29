import type { CodeRole } from '@/markdown/code_theme'

/**
 * HTML of a code block's content: one `<span class="line">` per line, so
 * the preview can number lines with a CSS counter (SPEC §8.3).
 */
export interface HighlightedToken {
  content: string
  /** Class of the token, painted by the style sheet of the page (`syntax-<role>`); none for plain text. */
  role?: CodeRole | null
  /** Bit flags: 1 italic, 2 bold, 4 underline; unset (negative) counts as none. */
  fontStyle?: number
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

/** The newline that ends the last line starts no new one. */
export function withoutFinalNewline(code: string): string {
  return code.replace(/\n$/, '')
}

export function plainCodeHtml(code: string): string {
  return withoutFinalNewline(code)
    .split('\n')
    .map((line) => `<span class="line">${escapeHtml(line)}</span>`)
    .join('\n')
}

function tokenStyle(fontStyle: number): string {
  const flags = Math.max(fontStyle, 0)
  return [
    flags & 1 ? 'font-style:italic' : '',
    flags & 2 ? 'font-weight:bold' : '',
    flags & 4 ? 'text-decoration:underline' : '',
  ]
    .filter(Boolean)
    .join(';')
}

function tokenHtml(token: HighlightedToken): string {
  const style = tokenStyle(token.fontStyle ?? 0)
  const attributes = [
    token.role ? ` class="syntax-${token.role}"` : '',
    style ? ` style="${style}"` : '',
  ].join('')
  const text = escapeHtml(token.content)
  return attributes ? `<span${attributes}>${text}</span>` : text
}

export function tokensToHtml(lines: readonly (readonly HighlightedToken[])[]): string {
  return lines.map((tokens) => `<span class="line">${tokens.map(tokenHtml).join('')}</span>`).join('\n')
}
