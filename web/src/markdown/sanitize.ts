import DOMPurify from 'dompurify'
import { noteLinkPrefix } from '@/helpers/note_links'

/**
 * Notes may contain raw HTML (`<mark>`, details…), so every piece of HTML
 * put in the preview goes through DOMPurify: no script, event handler,
 * `javascript:` URL, form or style sheet. Note links (`calepin://note/…`)
 * are allowed on top of the usual safe URLs.
 */
const escapedPrefix = noteLinkPrefix.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const allowedUris = new RegExp(
  `^(?:(?:https?|mailto|tel):|${escapedPrefix}|[^a-z]|[a-z+.-]+(?:[^a-z+.\\-:]|$))`,
  'i'
)

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ['target'],
    // Buttons and checkboxes stay (code copy, diagram controls, tasks): without
    // a form or a script they can only trigger the preview's own actions.
    FORBID_TAGS: ['style', 'form', 'textarea', 'select', 'iframe', 'object', 'embed'],
    ALLOWED_URI_REGEXP: allowedUris,
  })
}

/**
 * SVG produced by Mermaid. Its `<style>` element is kept (diagram styles are
 * scoped to the diagram's id); scripts, handlers and foreign objects go.
 */
export function sanitizeSvg(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['style'],
    FORBID_TAGS: ['foreignObject', 'script'],
  })
}
