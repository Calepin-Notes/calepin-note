/**
 * The link of a click that must leave the desktop app: a plain http(s) link
 * to another origin than the app's own pages. `null` for everything else
 * (in-app routes, anchors, downloads, blob and data URLs).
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
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return url.origin === appOrigin ? null : url.href
}

/**
 * Desktop app: external links open in the system browser instead of
 * replacing the app in its only window. Returns the function that stops it.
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
  root.addEventListener('click', onClick, true)
  return () => root.removeEventListener('click', onClick, true)
}
