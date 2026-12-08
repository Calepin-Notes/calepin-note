import type { MarkdownIt, StateCore } from 'markdown-it'
import { headingsFromTokens, type HeadingToken } from '@/helpers/headings'
import { isRenderEnv } from './env'

/**
 * Block-level additions: every block remembers its first source line
 * (`data-source-line`, 1-based) for scroll sync, links to lines and task
 * toggling, and every heading gets a GitHub-like anchor id. Blocks are
 * marked with the render's trust token, so that the sanitizer keeps these
 * attributes on them and nowhere else.
 */
function markSourceLines(state: StateCore): void {
  const env: unknown = state.env
  const nonce = isRenderEnv(env) ? env.nonce : null
  for (const token of state.tokens) {
    if (token.nesting !== 1) continue
    // Table cells: markdown-it writes their alignment as an inline style.
    if (nonce && token.attrGet('style')) token.attrSet('data-trust', nonce)
    if (!token.map) continue
    token.attrSet('data-source-line', String(token.map[0] + 1))
    if (nonce) token.attrSet('data-trust', nonce)
  }
}

function anchorHeadings(state: StateCore): void {
  const headings = headingsFromTokens(state.tokens as HeadingToken[])
  const openings = state.tokens.filter((token) => token.type === 'heading_open')
  for (const [index, token] of openings.entries()) {
    const heading = headings[index]
    if (heading) token.attrSet('id', heading.slug)
  }
}

export function blockRules(md: MarkdownIt): void {
  md.core.ruler.push('source_lines', markSourceLines)
  md.core.ruler.push('heading_anchors', anchorHeadings)
}
