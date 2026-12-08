/**
 * HTML of a code block's content: one `<span class="line">` per line, so
 * the preview can number lines with a CSS counter (SPEC §8.3).
 */
export interface CodeToken {
  content: string
  color?: string
  /** Bit flags: 1 italic, 2 bold, 4 underline. */
  fontStyle?: number
}

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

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

function tokenStyle(token: CodeToken): string {
  const flags = token.fontStyle ?? 0
  return [
    token.color && safeColor.test(token.color) ? `color:${token.color}` : '',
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
