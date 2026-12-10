import DOMPurify from 'dompurify'
import { noteLinkPrefix } from '@/helpers/note_links'

/**
 * Notes may contain raw HTML (`<mark>`, details…), so every piece of HTML
 * put in the preview goes through DOMPurify: no script, event handler,
 * `javascript:` URL, form or style sheet. Note links (`calepin://note/…`)
 * are allowed on top of the usual safe URLs.
 *
 * Notes are untrusted (synced, written by agents), so raw HTML may not
 * style itself (it could cover the app) nor carry the attributes the
 * preview acts on (task lines, buttons, note links). Only elements the
 * renderer wrote keep them: they carry this render's random token
 * (`data-trust`, or `data-trust-tree` for a whole generated subtree).
 */
const escapedPrefix = noteLinkPrefix.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const allowedUris = new RegExp(
  `^(?:(?:https?|mailto|tel):|${escapedPrefix}|[^a-z]|[a-z+.-]+(?:[^a-z+.\\-:]|$))`,
  'i'
)

const guardedAttributes = ['style', 'data-source-line', 'data-action', 'data-note-id', 'data-attachment-id']

/** Own instance: these hooks must not touch the SVG sanitizer. */
const purifier = DOMPurify(window)
let currentNonce = ''

function isTrusted(element: Element): boolean {
  if (!currentNonce) return false
  return (
    element.getAttribute('data-trust') === currentNonce ||
    element.closest(`[data-trust-tree="${currentNonce}"]`) !== null
  )
}

purifier.addHook('afterSanitizeAttributes', (node) => {
  if (!(node instanceof Element)) return
  if (!isTrusted(node)) {
    for (const name of guardedAttributes) node.removeAttribute(name)
  }
  if (node.tagName === 'A' && node.hasAttribute('target')) node.setAttribute('rel', 'noopener noreferrer')
})

function dropTrustTokens(html: string, nonce: string): string {
  return html.replaceAll(` data-trust="${nonce}"`, '').replaceAll(` data-trust-tree="${nonce}"`, '')
}

/**
 * Safe HTML for the preview. `nonce` is the token the renderer marked its
 * own elements with; ids are prefixed (`user-content-`) like on GitHub so
 * a heading never clobbers a property of `document`.
 */
export function sanitizeHtml(html: string, nonce = ''): string {
  currentNonce = nonce
  try {
    const clean = purifier.sanitize(html, {
      ADD_ATTR: ['target'],
      // Buttons and checkboxes stay (code copy, diagram controls, tasks): without
      // a form or a script they can only trigger the preview's own actions.
      FORBID_TAGS: ['style', 'form', 'textarea', 'select', 'iframe', 'object', 'embed'],
      ALLOWED_URI_REGEXP: allowedUris,
      SANITIZE_NAMED_PROPS: true,
    })
    return nonce ? dropTrustTokens(clean, nonce) : clean
  } finally {
    currentNonce = ''
  }
}

/** Id given to a heading anchor in the preview. */
export function anchorId(slug: string): string {
  return `user-content-${slug}`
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
