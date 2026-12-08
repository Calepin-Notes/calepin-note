import type { MarkdownIt, StateCore, Token } from 'markdown-it'
import { isRenderEnv } from './env'

/**
 * Block-level additions: every block remembers its first source line
 * (`data-source-line`, 1-based) for scroll sync, links to lines and task
 * toggling, and every heading gets a GitHub-like anchor id.
 */
function markSourceLines(state: StateCore): void {
  for (const token of state.tokens) {
    if (token.map && token.nesting === 1) token.attrSet('data-source-line', String(token.map[0] + 1))
  }
}

function headingText(tokens: readonly Token[], index: number): string {
  return tokens[index + 1]?.children?.map((child) => child.content).join('') ?? ''
}

function anchorHeadings(state: StateCore): void {
  const env: unknown = state.env
  if (!isRenderEnv(env)) return
  for (const [index, token] of state.tokens.entries()) {
    if (token.type === 'heading_open') token.attrSet('id', env.slug(headingText(state.tokens, index)))
  }
}

export function blockRules(md: MarkdownIt): void {
  md.core.ruler.push('source_lines', markSourceLines)
  md.core.ruler.push('heading_anchors', anchorHeadings)
}
