import type { MarkdownIt, RendererRule } from 'markdown-it'
import { parseAttachmentUrl, parseImageSizing } from '@calepin/shared'
import { escapeHtml } from '@/helpers/code_html'
import { isRenderEnv } from './env'

/**
 * Attachment images (SPEC §8.2, §8.3): `![w:320 h:240 caption](attachment:<id>)`
 * becomes an `<img>` with no `src`. The preview gives it an object URL of the
 * locally stored file once it is in the page (`usePreviewImages`); the
 * `attachment:` scheme never reaches the sanitizer's URL rules, and raw HTML
 * cannot write the `data-attachment-id` the preview acts on (only an element
 * the renderer wrote keeps it, see `sanitize.ts`).
 */
function withAttachmentImages(original: RendererRule | undefined): RendererRule {
  const fallback: RendererRule = (tokens, index, options, _env, self) =>
    self.renderToken(tokens, index, options)
  return (tokens, index, options, env, self) => {
    const token = tokens[index]
    const id = token ? parseAttachmentUrl(String(token.attrGet('src') ?? '')) : null
    if (!token || !id || !isRenderEnv(env)) return (original ?? fallback)(tokens, index, options, env, self)
    const { size, alt } = parseImageSizing(self.renderInlineAsText(token.children ?? [], options, env))
    const label = alt ? `${env.labels.openImage}: ${alt}` : env.labels.openImage
    const attributes = [
      'class="attachment-image"',
      `data-attachment-id="${escapeHtml(id.toLowerCase())}"`,
      'data-action="open-image"',
      `data-trust="${env.nonce}"`,
      'role="button"',
      'tabindex="0"',
      `alt="${escapeHtml(alt)}"`,
      `aria-label="${escapeHtml(label)}"`,
      size.width ? `width="${size.width}"` : '',
      size.height ? `height="${size.height}"` : '',
    ]
    return `<img ${attributes.filter(Boolean).join(' ')}>`
  }
}

export function imageRules(md: MarkdownIt): void {
  md.renderer.rules.image = withAttachmentImages(md.renderer.rules.image)
}
