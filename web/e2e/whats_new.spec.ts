import { expect, test, type Locator, type Page } from '@playwright/test'
import { violations } from './axe'
import { signIn, signUp } from './session'

/**
 * "What's new" (SPEC §8.9): the notice after an update, once per account,
 * its dialog, and the way back to it from the help. The tested build says
 * it is version 99.0.0 (playwright.config.ts).
 */
const notice = (page: Page) => page.getByTestId('whats-new-notice')
const news = (page: Page) => page.getByRole('dialog', { name: "What's new" })
const inbox = (page: Page) => page.getByTestId('notebook-tree').getByText('Inbox')

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

function versionRecorded(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/account') &&
      (response.request().postData() ?? '').includes('lastSeenVersion') &&
      response.ok()
  )
}

/**
 * An account last used with an older version: signing up records the
 * running version, replaced on its way to the server by an older one. The
 * reload is then the first opening after the update.
 */
async function signUpBeforeUpdate(page: Page, prefix: string): Promise<string> {
  await page.route('**/api/account', (route) => {
    const sent = route.request().postDataJSON() as Record<string, unknown>
    const older = 'lastSeenVersion' in sent ? { ...sent, lastSeenVersion: '0.3.0' } : sent
    return route.continue({ postData: older })
  })
  const recorded = versionRecorded(page)
  const email = await signUp(page, prefix)
  await recorded
  await page.unroute('**/api/account')
  await page.reload()
  await expect(inbox(page)).toBeVisible()
  return email
}

test('after an update, the notice opens the news once, on every device; the help opens them again', async ({
  page,
  browser,
}) => {
  const email = await signUpBeforeUpdate(page, 'whats-new')
  await expect(notice(page)).toContainText('Calepin Notes was updated')
  expect(await violations(page)).toEqual([])

  // Left alone, it is still there at the next opening.
  await page.reload()
  await expect(notice(page)).toContainText('Calepin Notes was updated')

  const recorded = versionRecorded(page)
  await notice(page).getByRole('button', { name: "See what's new" }).click()
  await recorded
  await expect(news(page).getByRole('heading', { name: /^Version 0\.4\.0/ })).toBeVisible()
  await expect(news(page)).toContainText('Markdown ZIP exports include the images')
  expect(await violations(page)).toEqual([])
  await news(page).getByRole('button', { name: 'Close' }).click()
  await expect(news(page)).toBeHidden()

  // Seen: nothing more after a full reload, nor on another device.
  await page.reload()
  await expect(inbox(page)).toBeVisible()
  await expect(notice(page)).toBeEmpty()
  const context = await browser.newContext()
  const other = await context.newPage()
  await signIn(other, email, { goto: true })
  await expect(inbox(other)).toBeVisible()
  await expect(notice(other)).toBeEmpty()
  await context.close()

  await page.getByRole('link', { name: 'Help' }).click()
  await page.getByRole('button', { name: "See what's new" }).click()
  await expect(news(page).getByRole('heading', { name: /^Version 0\.4\.0/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(news(page)).toBeHidden()
  await expect(page).toHaveURL('/help')
})

test('closing the notice is enough, and lasts after a reload', async ({ page }) => {
  await signUpBeforeUpdate(page, 'whats-new-close')

  const recorded = versionRecorded(page)
  await notice(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(notice(page)).toBeEmpty()
  await recorded

  await page.reload()
  await expect(inbox(page)).toBeVisible()
  await expect(notice(page)).toBeEmpty()
})

test('a new account is not told about past versions', async ({ page }) => {
  const recorded = versionRecorded(page)
  await signUp(page, 'whats-new-first')
  await recorded
  await expect(notice(page)).toBeEmpty()

  await page.reload()
  await expect(inbox(page)).toBeVisible()
  await expect(notice(page)).toBeEmpty()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the notice stays clear of the new note button, and out of the note', async ({ page }) => {
    await signUpBeforeUpdate(page, 'whats-new-phone')

    const card = notice(page).locator('> div')
    await expect(card).toBeVisible()
    const cardBox = await boxOf(card)
    const buttonBox = await boxOf(page.getByTestId('new-note'))
    expect(cardBox.x).toBeGreaterThanOrEqual(0)
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(390)
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(buttonBox.y)

    await page.getByTestId('new-note').tap()
    await expect(page.getByTestId('editor-column')).toBeVisible()
    await expect(notice(page)).toBeHidden()
  })
})
