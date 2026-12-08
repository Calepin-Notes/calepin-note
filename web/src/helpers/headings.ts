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

const atxHeading = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t#]*$/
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

/** ATX headings outside fenced code blocks. */
export function extractHeadings(body: string): Heading[] {
  const unique = slugCounter()
  let inFence = false
  return body.split('\n').flatMap((text, index) => {
    if (isFenceLine(text)) inFence = !inFence
    const match = inFence ? null : atxHeading.exec(text)
    if (!match?.[1] || match[2] === undefined) return []
    const label = match[2].trim()
    return [{ level: match[1].length, text: label, slug: unique(label), line: index + 1 }]
  })
}
