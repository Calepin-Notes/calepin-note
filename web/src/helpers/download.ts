/**
 * Saves a generated file through the browser's download (works offline:
 * nothing goes over the network).
 */

/**
 * Delay before the object URL is released: some browsers read it after
 * the click event has returned.
 */
export const revokeDelayMs = 10_000

/**
 * Downloads `blob` as `fileName` with a temporary `<a download>`; the
 * object URL is revoked afterwards.
 */
export function downloadBlob(blob: Blob, fileName: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob)
  // A download link, not navigation: allowed by local-first-data-access.
  const link = doc.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.hidden = true
  doc.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs)
  }
}
