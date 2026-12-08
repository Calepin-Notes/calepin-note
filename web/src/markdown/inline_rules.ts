import type { MarkdownIt, RendererRule } from 'markdown-it'
import { colorLiteral } from '@/helpers/color_literal'
import { escapeHtml } from '@/helpers/code_html'
import { parseNoteLink } from '@/helpers/note_links'
import { isRenderEnv } from './env'

/**
 * Inline additions: color swatches in inline code, note links and external
 * links, HTML comments hidden (SPEC §8.2, §8.3).
 */
const renderInlineCode: RendererRule = (tokens, index, _options, env) => {
  const content = tokens[index]?.content ?? ''
  const color = colorLiteral(content)
  const swatch = color ? `<span class="color-swatch" style="background-color: ${escapeHtml(color)}"></span>` : ''
  const trust = isRenderEnv(env) ? ` data-trust-tree="${env.nonce}"` : ''
  return `<code class="inline-code"${trust}>${swatch}${escapeHtml(content)}</code>`
}

/** KaTeX output is generated, its inline styles are kept. */
function trustingMath(original: RendererRule | undefined): RendererRule {
  return (tokens, index, options, env, self) => {
    const html = original ? original(tokens, index, options, env, self) : ''
    return isRenderEnv(env) ? html.replace(/^(\s*<[a-z]+)/i, `$1 data-trust-tree="${env.nonce}"`) : html
  }
}

function withLinkAttributes(md: MarkdownIt): RendererRule {
  const fallback: RendererRule = (tokens, index, options, _env, self) => self.renderToken(tokens, index, options)
  const original = md.renderer.rules.link_open ?? fallback
  return (tokens, index, options, env, self) => {
    const token = tokens[index]
    const href = String(token?.attrGet('href') ?? '')
    const noteLink = parseNoteLink(href)
    if (token && noteLink) {
      token.attrJoin('class', 'note-link')
      token.attrSet('data-note-id', noteLink.noteId)
      if (isRenderEnv(env)) token.attrSet('data-trust', env.nonce)
    } else if (token && /^https?:/i.test(href)) {
      token.attrSet('target', '_blank')
      token.attrSet('rel', 'noopener noreferrer')
    }
    return original(tokens, index, options, env, self)
  }
}

/** Drops HTML comments, keeps any other raw HTML (sanitized afterwards). */
function hidingComments(original: RendererRule | undefined): RendererRule {
  return (tokens, index, options, env, self) => {
    const content = tokens[index]?.content ?? ''
    const withoutComments = content.replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    if (withoutComments.trim() === '') return ''
    const token = tokens[index]
    if (token) token.content = withoutComments
    return original ? original(tokens, index, options, env, self) : withoutComments
  }
}

export function inlineRules(md: MarkdownIt): void {
  md.renderer.rules.code_inline = renderInlineCode
  md.renderer.rules.link_open = withLinkAttributes(md)
  md.renderer.rules.html_block = hidingComments(md.renderer.rules.html_block)
  md.renderer.rules.html_inline = hidingComments(md.renderer.rules.html_inline)
  md.renderer.rules.math_inline = trustingMath(md.renderer.rules.math_inline)
  md.renderer.rules.math_block = trustingMath(md.renderer.rules.math_block)
}
