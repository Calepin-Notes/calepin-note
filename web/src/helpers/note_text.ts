/**
 * Plain text of a Markdown body for the note list: the first meaningful
 * line (`noteExcerpt`) or the whole body on one line (search snippets),
 * without the most common markup.
 */
const linePrefix = /^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/
const blockMarker = /^(?:```|~~~|---|\*\*\*)/
const link = /!?\[([^\]]*)\]\([^)]*\)/g
/** Emphasis and code marks; an underscore inside a word (`snake_case`) stays. */
const inlineMarks = /[*`~]|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu

function withoutLinePrefix(line: string): string {
  return line.replace(linePrefix, '').trim()
}

function isTextLine(line: string): boolean {
  return line !== '' && !blockMarker.test(line)
}

/** Inline markup removed: emphasis and code marks, links and images reduced to their text. */
export function stripInlineMarkup(text: string): string {
  return text.replace(link, '$1').replace(inlineMarks, '')
}

/** First meaningful line of a Markdown body, for the note list preview. */
export function noteExcerpt(body: string, maxLength = 140): string {
  const plain = stripInlineMarkup(body.split('\n').map(withoutLinePrefix).find(isTextLine) ?? '')
  return plain.length > maxLength ? `${plain.slice(0, maxLength - 1).trimEnd()}…` : plain
}

/** A whole Markdown body as one line of plain text (block markers, fences and inline markup gone). */
export function plainTextLine(body: string): string {
  const lines = body.split('\n').map(withoutLinePrefix).filter(isTextLine).map(stripInlineMarkup)
  return lines.join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * A note with neither title nor content (just created): opening it puts the
 * cursor in its title.
 */
export function isBlankNote(note: { title: string; body: string }): boolean {
  return note.title.trim() === '' && note.body.trim() === ''
}
