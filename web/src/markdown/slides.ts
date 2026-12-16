import { markdownParser } from './renderer'

/** Heading levels that start a new slide: `#` and `##` (SPEC §8.10). */
export const SLIDE_HEADING_TAGS: ReadonlySet<string> = new Set(['h1', 'h2'])

/** The parts of a markdown-it token that slide splitting reads. */
interface SlideToken {
  type: string
  tag: string
  level: number
  map: [number, number] | null
}

/**
 * 0-based lines where a slide starts: top-level `#` and `##` headings, ATX
 * or setext. Headings inside code blocks, quotes or lists do not count, so
 * a slide never cuts a block in two.
 */
export function slideStartLines(body: string): number[] {
  const tokens = markdownParser().parse(body, {}) as SlideToken[]
  return tokens
    .filter(
      (token) => token.type === 'heading_open' && token.level === 0 && SLIDE_HEADING_TAGS.has(token.tag)
    )
    .map((token) => token.map?.[0] ?? 0)
}

/**
 * A note body cut into slides at its `#` and `##` headings (presentation
 * mode, SPEC §8.10): each slide is the Markdown from one heading to the
 * next. Text before the first heading is a slide of its own; blank slides
 * are dropped. A body without such a heading is one slide; an empty body,
 * none.
 */
export function splitSlides(body: string): string[] {
  const lines = body.split(/\r?\n/)
  const starts = [0, ...slideStartLines(body).filter((line) => line > 0)]
  return starts
    .map((start, index) =>
      lines
        .slice(start, starts[index + 1] ?? lines.length)
        .join('\n')
        .trim()
    )
    .filter((slide) => slide !== '')
}
