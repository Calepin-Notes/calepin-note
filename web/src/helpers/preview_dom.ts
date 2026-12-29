import { publicSharedAttachmentApiPath } from '@calepin/shared'
import { anchorId } from '@/markdown/sanitize'
import { noteLinkPrefix } from './note_links'

/**
 * Small DOM steps on the rendered, sanitized HTML of a note, shared by the
 * in-app preview and the public page of a shared note.
 */

/** Text of the code block a « copy » button belongs to. */
export function codeOfCopyButton(button: Element): string {
  return button.closest('.code-block')?.querySelector('code')?.textContent ?? ''
}

/**
 * Copies the code block of a « copy » button, then marks the button as
 * copied; resolves to whether the clipboard took it.
 */
export async function copyCodeBlock(button: HTMLElement, copiedTitle: string): Promise<boolean> {
  if (!navigator.clipboard) return false
  try {
    await navigator.clipboard.writeText(codeOfCopyButton(button))
  } catch {
    return false
  }
  button.dataset.copied = 'true'
  button.title = copiedTitle
  return true
}

/** Element a heading slug (or a footnote id) points to: ids carry the sanitizer's prefix. */
export function anchorElement(root: ParentNode | null, slug: string): Element | null {
  return root?.querySelector(`[id="${CSS.escape(anchorId(slug))}"]`) ?? null
}

/** What makes an attachment image a control of the app's preview (it opens the viewer there). */
const imageControlAttributes = ['role', 'tabindex', 'aria-label', 'data-action']

/** Shows each attachment image from the public route of the link; never from the account's. */
function showPublicImages(root: ParentNode, slug: string): void {
  for (const image of root.querySelectorAll<HTMLImageElement>('img[data-attachment-id]')) {
    const url = publicSharedAttachmentApiPath(slug, image.dataset.attachmentId ?? '')
    if (image.getAttribute('src') !== url) image.setAttribute('src', url)
    for (const name of imageControlAttributes) image.removeAttribute(name)
  }
}

/** Links to other notes of the account lead nowhere for a visitor: they become plain text. */
function dropNoteLinks(root: ParentNode): void {
  for (const link of root.querySelectorAll('a[href]')) {
    if (!link.getAttribute('href')?.startsWith(noteLinkPrefix)) continue
    link.removeAttribute('href')
    link.removeAttribute('data-note-id')
  }
}

/**
 * Makes the rendered body of a shared note read-only for a visitor, in
 * place: attachment images load from the public route of the link and are
 * plain images, task checkboxes are disabled, links to other notes are
 * plain text. Code blocks keep the light colors of the reference identity, on
 * their light background, whatever the visitor's system asks for. The HTML is
 * the preview's, already sanitized: this only removes abilities, and the one
 * URL it writes is built from the slug and an attachment id the renderer
 * validated.
 */
export function makeSharedBodyStatic(root: ParentNode, slug: string): void {
  showPublicImages(root, slug)
  for (const box of root.querySelectorAll('input[type="checkbox"]')) box.setAttribute('disabled', '')
  dropNoteLinks(root)
  for (const block of root.querySelectorAll<HTMLElement>('.code-block')) block.dataset.theme = 'light'
}
