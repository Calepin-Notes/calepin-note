import { expect, test, type Page } from '@playwright/test'
import { nativeCalls, playNativeSide } from './desktop_app'
import { expectImageShown, pastePng } from './image'
import { accountButton, signUp } from './session'

/**
 * The phone app (SPEC §8.10 ter): the phone layout, requests through the
 * native side, nothing of the desktop app.
 */
const list = (page: Page) => page.getByTestId('list-column')
const panel = (page: Page) => page.getByTestId('note-panel')

test.beforeEach(async ({ page }) => {
  await playNativeSide(page)
})

test('writes a note through the native side, and keeps it after a relaunch', async ({ page }) => {
  await signUp(page, 'phone-app')
  await page.getByTestId('notebook-tree').getByText('Inbox').tap()
  await page.getByRole('button', { name: 'New note', exact: true }).tap()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('From the phone app')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.goto('/')
  await page.getByTestId('notebook-tree').getByText('Inbox').tap()

  await expect(list(page).getByText('From the phone app')).toBeVisible()
  // One column at a time: the phone's layout, not a desktop window's.
  await expect(page.getByTestId('sidebar-column')).toBeHidden()
})

test('asks nothing of the tray, and has no service worker nor Advanced tab', async ({ page }) => {
  const email = await signUp(page, 'phone-app')
  await expect(accountButton(page, email)).toBeVisible()

  expect(await nativeCalls(page, 'set_tray_locale')).toEqual([])
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0)

  await page.goto('/settings/advanced')
  await expect(page).not.toHaveURL(/advanced/)
})

test('opens a web link in the browser', async ({ page }) => {
  await page.goto('/login')
  await page.evaluate(() => {
    const link = document.createElement('a')
    link.href = 'https://example.com/page'
    link.textContent = 'Elsewhere'
    document.body.prepend(link)
  })

  await page.getByRole('link', { name: 'Elsewhere' }).tap()

  await expect
    .poll(() => nativeCalls(page, 'plugin:opener|open_url'))
    .toEqual([expect.objectContaining({ url: 'https://example.com/page' })])
  await expect(page).toHaveURL(/\/login/)
})

/** The system erases the web view's database; the app's files are still there. */
async function eraseStorage(page: Page): Promise<void> {
  await page.route('**/erase', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto('/erase')
  await page.evaluate(async () => {
    for (const { name } of await indexedDB.databases()) {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name as string)
        request.onsuccess = () => resolve()
        request.onerror = () => reject(new Error('not erased'))
      })
    }
  })
}

test('keeps an unsent note in a file of the app, and brings it back once the storage is erased', async ({
  page,
}) => {
  await signUp(page, 'phone-app')
  await page.route('**/api/sync/push', (route) => route.abort())
  await page.getByTestId('notebook-tree').getByText('Inbox').tap()
  await page.getByRole('button', { name: 'New note', exact: true }).tap()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Written in the train')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  const saves = async () => (await nativeCalls(page, 'outbox_backup_save')) as { value: string }[]
  await expect.poll(async () => (await saves()).at(-1)?.value).toContain('Written in the train')
  const file = (await saves()).at(-1)?.value

  // The system erases the web view's database; the app's file is still there.
  await playNativeSide(page, { outbox_backup_load: file })
  await eraseStorage(page)
  await page.unroute('**/api/sync/push')
  const pushed = page.waitForResponse(
    (response) => response.url().includes('/api/sync/push') && response.ok()
  )
  await page.goto('/')
  await pushed

  await page.getByTestId('notebook-tree').getByText('Inbox').tap()
  await expect(list(page).getByText('Written in the train')).toBeVisible()
  await expect.poll(() => nativeCalls(page, 'outbox_backup_clear')).not.toEqual([])
})

test('keeps an image not sent in a file of its own, and sends it once the storage was erased', async ({
  page,
}) => {
  await signUp(page, 'phone-app')
  await page.route('**/api/sync/push', (route) => route.abort())
  await page.getByTestId('notebook-tree').getByText('Inbox').tap()
  await page.getByRole('button', { name: 'New note', exact: true }).tap()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Photo of the train')
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await pastePng(content, 'train.png')
  await expect(content).toContainText('![train](attachment:')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  const copies = () => nativeCalls(page, 'outbox_backup_save_image')
  await expect.poll(async () => (await copies()).length).toBe(1)
  const message = Uint8Array.from(Object.values((await copies())[0] as Record<string, number>))
  // The image, as the app resized it, follows the head of the message.
  const image = Buffer.from(message.slice(4 + new DataView(message.buffer).getUint32(0)))
  const saves = async () => (await nativeCalls(page, 'outbox_backup_save')) as { value: string }[]
  await expect.poll(async () => (await saves()).at(-1)?.value).toMatch(/attachment:.*train\.webp/)
  const file = (await saves()).at(-1)?.value

  await playNativeSide(page, {
    outbox_backup_load: file,
    outbox_backup_load_image: { base64: image.toString('base64') },
  })
  await eraseStorage(page)
  await page.unroute('**/api/sync/push')
  const uploaded = page.waitForResponse(
    (response) => response.request().method() === 'PUT' && response.url().includes('/api/attachments/')
  )
  await page.goto('/')
  expect((await uploaded).status()).toBe(201)

  await page.getByTestId('notebook-tree').getByText('Inbox').tap()
  await list(page).getByText('Photo of the train').tap()
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.press('ControlOrMeta+e')
  await expectImageShown(panel(page).locator('img[data-attachment-id]'))
})
