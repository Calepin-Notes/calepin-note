import { expect, test } from '@playwright/test'
import { accountButton, signUp } from './session'

/**
 * The installed app (service worker active, project "pwa") with a server
 * that never answers: its files and its notes both come from the device
 * (issue #325).
 */
test('the service worker and the notes of the device open the app while the server hangs', async ({
  page,
  context,
}) => {
  const email = await signUp(page, 'startup-pwa')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  let asked = 0
  // Never fulfilled nor continued: the request hangs.
  await context.route('**/api/**', () => {
    asked += 1
  })

  await page.reload()

  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible({ timeout: 5_000 })
  await expect(accountButton(page, email)).toBeVisible()
  expect(asked).toBeGreaterThan(0)
})
