import { expect, test } from '@playwright/test'
import { playNativeSide } from './desktop_app'
import { signUp } from './session'

/** The lookup of a pasted address goes through the native side, which stops it too (issue #121). */
test('a title lookup that never answers is stopped on the native side after 8 seconds', async ({ page }) => {
  const address = 'https://example.test/page'
  await page.route('**/api/url-title', () => new Promise(() => undefined))
  await playNativeSide(page)
  await signUp(page, 'desktop-url-title')
  const panel = page.getByTestId('note-panel')
  const content = panel.getByRole('textbox', { name: 'Content' })
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel.getByRole('textbox', { name: 'Title' }).fill('Too slow')
  await content.click()
  const stopped = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith('/api/url-title'),
    timeout: 15_000,
  })

  await content.evaluate((element, pasted) => {
    const transfer = new DataTransfer()
    transfer.setData('text/plain', pasted)
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
    )
  }, address)

  expect((await stopped).failure()?.errorText).toBe('net::ERR_ABORTED')
  await expect(content).toHaveText(address)
})
