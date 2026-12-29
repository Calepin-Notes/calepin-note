import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { attachmentStatus, expectImageShown, pastePng } from './image'
import { signIn, signUp } from './session'
import { expectPushed } from './synced'

/**
 * Images pasted while offline (SPEC §8, phase 9): stored on the device and
 * shown at once, still there after a reload, uploaded once the network is
 * back, and downloaded on first display by another device. Runs against the
 * production build with its service worker (project "pwa"), like offline.spec.ts.
 */
let email: string

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'attachments-offline')
  await page.close()
})

const syncTimeout = { timeout: 20_000 }
const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const noteList = (page: Page) => page.getByTestId('note-list')
const syncState = (page: Page) => page.getByTestId('sync-state')
const notebookTree = (page: Page) => page.getByTestId('notebook-tree')

/** Signs in, then reloads once the service worker controls the page. */
async function openControlledApp(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signIn(page, email, { goto: true })
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
  return { context, page }
}

test('an image pasted offline is shown, survives a reload, uploads once online and reaches another device', async ({
  browser,
}) => {
  const title = `Offline image ${Date.now()}`
  const { context, page } = await openControlledApp(browser)

  // The note reaches the server first: the file is uploaded for an existing note.
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await expectPushed(page)

  await context.setOffline(true)
  await expect(syncState(page)).toHaveText('Offline', syncTimeout)
  await content(page).click()
  await pastePng(content(page))
  await expect(content(page)).toContainText('![pixel](attachment:')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.keyboard.press('ControlOrMeta+e')
  const image = preview(page).locator('img[data-attachment-id]')
  await expectImageShown(image)
  const id = (await image.getAttribute('data-attachment-id')) ?? ''
  expect(id).toMatch(/^[0-9a-f-]{36}$/)

  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expectImageShown(preview(page).locator('img[data-attachment-id]'))

  await context.setOffline(false)
  await expect.poll(() => attachmentStatus(page, id), { timeout: 40_000, intervals: [1_000] }).toBe(200)
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signIn(otherPage, email, { goto: true })
  await noteList(otherPage).getByRole('button', { name: title }).click()
  await otherPage.keyboard.press('ControlOrMeta+e')
  await expectImageShown(preview(otherPage).locator('img[data-attachment-id]'))
  await other.close()
  await context.close()
})
