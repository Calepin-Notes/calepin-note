/**
 * Headings of a Markdown body, with stable slugs used as anchors in the
 * preview and as targets of note links (`#heading-slug`).
 */
export interface Heading {
  level: number
  text: string
  slug: string
  /** 1-based line number in the body. */
  line: number
}

const fence = /^ {0,3}(`{3,}|~{3,})/

/** GitHub-like slug: lower case, punctuation removed, spaces to hyphens. */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

/**
 * Makes slugs unique the way GitHub does: the second "Intro" becomes
 * "intro-1". Returns a function to call for each heading, in order.
 */
export function slugCounter(): (text: string) => string {
  const seen = new Map<string, number>()
  return (text) => {
    const base = slugify(text)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}-${count}`
  }
}

/** Whether a line opens or closes a fenced code block. */
export function isFenceLine(line: string): boolean {
  return fence.test(line)
}

/** The parts of a markdown-it token that heading extraction reads. */
export interface HeadingToken {
  type: string
  tag: string
  map: [number, number] | null
  content: string
  children: HeadingToken[] | null
}

const textTypes = new Set(['text', 'code_inline', 'math_inline'])

/** Plain text of a heading's inline token: link and emphasis syntax dropped. */
export function headingText(inline: HeadingToken | undefined): string {
  const parts = (inline?.children ?? []).map((child) => {
    if (textTypes.has(child.type)) return child.content
    return child.type === 'softbreak' || child.type === 'hardbreak' ? ' ' : ''
  })
  return parts.join('').trim()
}

/**
 * Headings of a parsed note (ATX and setext, inside quotes and lists too),
 * with the slugs the preview uses as anchors. One source for the preview
 * and for note links, so both always agree.
 */
export function headingsFromTokens(tokens: readonly HeadingToken[]): Heading[] {
  const unique = slugCounter()
  return tokens.flatMap((token, index) => {
    if (token.type !== 'heading_open') return []
    const text = headingText(tokens[index + 1])
    return [{ level: Number(token.tag.slice(1)), text, slug: unique(text), line: (token.map?.[0] ?? 0) + 1 }]
  })
}
