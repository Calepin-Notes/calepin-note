/** Links the system handles itself, whatever their target. */
const SYSTEM_PROTOCOLS = new Set(['mailto:'])

/**
 * The link of a click that must leave the desktop app: a plain http(s) link
 * to another origin than the app's own pages, or a mail link. `null` for
 * everything else (in-app routes, anchors, downloads, blob and data URLs).
 */
export function externalLinkOf(event: MouseEvent, appOrigin: string): string | null {
  const target = event.target
  if (!(target instanceof Element)) return null
  const anchor = target.closest('a[href]')
  if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')) return null
  let url: URL
  try {
    url = new URL(anchor.href)
  } catch {
    return null
  }
  if (SYSTEM_PROTOCOLS.has(url.protocol)) return url.href
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return url.origin === appOrigin ? null : url.href
}

/** Middle button, reported by `auxclick`: "open in a new tab" on the web. */
const MIDDLE_BUTTON = 1

/**
 * Desktop app: external links open in the system browser (or mail client)
 * instead of replacing the app in its only window, with the main button as
 * with the middle one. Returns the function that stops it.
 */
export function openExternalLinksWith(
  open: (url: string) => Promise<void>,
  root: Document = document,
  appOrigin: string = window.location.origin
): () => void {
  const onClick = (event: MouseEvent) => {
    const url = externalLinkOf(event, appOrigin)
    if (url === null) return
    event.preventDefault()
    open(url).catch(() => undefined)
  }
  const onAuxClick = (event: MouseEvent) => {
    if (event.button === MIDDLE_BUTTON) onClick(event)
  }
  root.addEventListener('click', onClick, true)
  root.addEventListener('auxclick', onAuxClick, true)
  return () => {
    root.removeEventListener('click', onClick, true)
    root.removeEventListener('auxclick', onAuxClick, true)
  }
}
