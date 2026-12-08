/**
 * First meaningful line of a Markdown body, without the most common markup,
 * for the note list preview.
 */
export function noteExcerpt(body: string, maxLength = 140): string {
  const line =
    body
      .split('\n')
      .map((text) => text.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/, '').trim())
      .find((text) => text !== '' && !/^(?:```|---|\*\*\*)/.test(text)) ?? ''
  const plain = line.replace(/[*_`~]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  return plain.length > maxLength ? `${plain.slice(0, maxLength - 1).trimEnd()}…` : plain
}

/**
 * A note with neither title nor content (just created): opening it puts the
 * cursor in its title.
 */
export function isBlankNote(note: { title: string; body: string }): boolean {
  return note.title.trim() === '' && note.body.trim() === ''
}
