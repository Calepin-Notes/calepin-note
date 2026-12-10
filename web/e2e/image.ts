import { expect, type Locator, type Page } from '@playwright/test'

/** A real 1x1 PNG: the browser must decode it for the app to accept it. */
export const pngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

export const pngBuffer = Buffer.from(pngBase64, 'base64')

/** Pastes a PNG file into the editor, as the clipboard would. */
export async function pastePng(content: Locator, name = 'pixel.png'): Promise<void> {
  // Let the editor mount and take focus first: a paste sent too early is lost.
  await content.click()
  await content.evaluate(
    (element, { data, fileName }) => {
      const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([bytes], fileName, { type: 'image/png' }))
      element.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
      )
    },
    { data: pngBase64, fileName: name }
  )
}

/** Waits until an image of the preview is loaded and decoded. */
export async function expectImageShown(image: Locator): Promise<void> {
  await expect(image).toBeVisible()
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0))
    .toBe(true)
}

/** Status of `GET /api/attachments/:id` as the signed-in page sees it. */
export function attachmentStatus(page: Page, id: string): Promise<number> {
  return page.evaluate(async (attachmentId) => {
    const me = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } })
    const user = ((await me.json()) as { data: { id: string } }).data.id
    const response = await fetch(`/api/attachments/${attachmentId}`, {
      headers: { 'X-Expected-User': user },
    })
    return response.status
  }, id)
}
