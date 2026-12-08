import type { Heading, HeadingToken } from '@/helpers/headings'
import { headingsFromTokens } from '@/helpers/headings'
import { markdownParser } from './renderer'

/**
 * Headings of a note body, parsed by the preview's own Markdown parser, so
 * that note links (`#slug`) and the preview's anchors always agree.
 */
export function noteHeadings(body: string): Heading[] {
  return headingsFromTokens(markdownParser().parse(body, {}) as HeadingToken[])
}
