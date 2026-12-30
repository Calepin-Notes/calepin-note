import { expect, test, type Page } from '@playwright/test'
import { gifBytes, pngHeader } from '../src/test/image_bytes'
import { attachmentStatus, expectImageShown, pasteImage, pastePng, pngBuffer } from './image'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'attachments')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const noteList = (page: Page) => page.getByTestId('note-list')

async function createNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
}

async function reopen(page: Page, title: string): Promise<void> {
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
}

test('pastes an image, shows it, and keeps it and its upload after a reload', async ({ page }) => {
  const title = `Pasted image ${Date.now()}`
  await createNote(page, title)

  await pastePng(content(page), 'holiday.png')

  await expect(content(page)).toContainText('![holiday](attachment:')
  await page.keyboard.press('ControlOrMeta+e')
  const image = preview(page).locator('img[data-attachment-id]')
  await expectImageShown(image)
  const id = (await image.getAttribute('data-attachment-id')) ?? ''
  await expect.poll(() => attachmentStatus(page, id), { timeout: 30_000 }).toBe(200)

  await reopen(page, title)
  await expectImageShown(preview(page).locator('img[data-attachment-id]'))
})

test('inserts an image from the slash command and the file picker', async ({ page }) => {
  const title = `Picked image ${Date.now()}`
  await createNote(page, title)

  await content(page).click()
  await page.keyboard.type('/image')
  const option = page.getByRole('option', { name: '/Image' })
  await expect(option).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await option.click()
  await (await chooser).setFiles({ name: 'chosen.png', mimeType: 'image/png', buffer: pngBuffer })

  await expect(content(page)).toContainText('![chosen](attachment:')
  await reopen(page, title)
  await expect(content(page)).toContainText('![chosen](attachment:')
})

test('lists an image the server refused, still there after a reload, and sends it again', async ({
  page,
}) => {
  const title = `Refused upload ${Date.now()}`
  const uploads = '**/api/attachments/*'
  await page.route(uploads, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 413, json: { errors: [{ code: 'E_ATTACHMENT_QUOTA_EXCEEDED' }] } })
      : route.fallback()
  )
  await createNote(page, title)
  await pastePng(content(page), 'holiday.png')
  const failed = page.getByTestId('failed-uploads')
  await expect(failed.getByRole('button', { name: '1 image could not be sent' })).toBeVisible()

  await reopen(page, title)
  await failed.getByRole('button', { name: '1 image could not be sent' }).click()
  await expect(failed.getByTestId('failed-upload')).toContainText('holiday')
  await expect(failed.getByTestId('failed-upload')).toContainText(title)
  await expect(failed.getByRole('button', { name: 'Try again' })).toBeInViewport({ ratio: 1 })
  await page.unroute(uploads)
  await failed.getByRole('button', { name: 'Try again' }).click()

  await expect(failed).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+e')
  const id = (await preview(page).locator('img[data-attachment-id]').getAttribute('data-attachment-id')) ?? ''
  await expect.poll(() => attachmentStatus(page, id), { timeout: 30_000 }).toBe(200)
  await page.reload()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced')
  await expect(failed).toHaveCount(0)
})

test('waits when the server says it is too much, then sends the image without calling it refused', async ({
  page,
}) => {
  const title = `Too many uploads ${Date.now()}`
  const sentAt: number[] = []
  await page.route('**/api/attachments/*', (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    sentAt.push(Date.now())
    if (sentAt.length > 1) return route.fallback()
    const json = { code: 'E_TOO_MANY_REQUESTS', message: 'Too many requests' }
    return route.fulfill({ status: 429, headers: { 'Retry-After': '6' }, json })
  })
  await createNote(page, title)
  await pastePng(content(page), 'holiday.png')
  await expect.poll(() => sentAt.length).toBe(1)
  await expect(page.getByText('1 image to send', { exact: true })).toBeVisible()
  await expect(page.getByTestId('failed-uploads')).toHaveCount(0)

  await expect.poll(() => sentAt.length, { timeout: 30_000 }).toBe(2)

  // The usual backoff would have sent it after 2 s.
  expect((sentAt[1] ?? 0) - (sentAt[0] ?? 0)).toBeGreaterThanOrEqual(5_900)
  await reopen(page, title)
  await page.keyboard.press('ControlOrMeta+e')
  const id = (await preview(page).locator('img[data-attachment-id]').getAttribute('data-attachment-id')) ?? ''
  await expect.poll(() => attachmentStatus(page, id)).toBe(200)
  await expect(page.getByTestId('failed-uploads')).toHaveCount(0)
})

test('no longer lists a refused image taken out of the note', async ({ page }) => {
  const title = `Refused then removed ${Date.now()}`
  await page.route('**/api/attachments/*', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 413, json: { errors: [{ code: 'E_ATTACHMENT_QUOTA_EXCEEDED' }] } })
      : route.fallback()
  )
  await createNote(page, title)
  await pastePng(content(page), 'holiday.png')
  const failed = page.getByTestId('failed-uploads')
  await expect(failed).toBeVisible()

  await content(page).press('ControlOrMeta+a')
  await content(page).press('Delete')
  await expect(failed).toHaveCount(0)

  await reopen(page, title)
  await expect(content(page)).not.toContainText('attachment:')
  await expect(failed).toHaveCount(0)
})

test('refuses a file that is not an image and says so', async ({ page }) => {
  await createNote(page, `Refused file ${Date.now()}`)

  await content(page).evaluate((element) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
    )
  })

  await expect(page.getByTestId('attachment-notice')).toContainText('notes.pdf is not an image.')
  await expect(content(page)).not.toContainText('attachment:')
})

test('refuses a huge image on its header alone, before decoding it', async ({ page }) => {
  await createNote(page, `Huge image ${Date.now()}`)

  // Nothing follows the header: decoding this file would call it unreadable.
  await pasteImage(content(page), { name: 'huge.png', type: 'image/png', data: pngHeader(20_000, 20_000) })

  await expect(page.getByTestId('attachment-notice')).toContainText('huge.png is too large')
  await expect(content(page)).not.toContainText('attachment:')
})

test('resizes a wide still GIF, and refuses the same one animated', async ({ page }) => {
  const title = `Wide GIF ${Date.now()}`
  await createNote(page, title)

  await pasteImage(content(page), { name: 'moving.gif', type: 'image/gif', data: gifBytes(2000, 10, 2) })
  await expect(page.getByTestId('attachment-notice')).toContainText('moving.gif is an animated GIF too large')
  await expect(content(page)).not.toContainText('attachment:')
  await pasteImage(content(page), { name: 'still.gif', type: 'image/gif', data: gifBytes(2000, 10) })
  await expect(content(page)).toContainText('![still](attachment:')

  await reopen(page, title)
  await page.keyboard.press('ControlOrMeta+e')
  const image = preview(page).locator('img[data-attachment-id]')
  await expectImageShown(image)
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1600)
})

test('resizes the image with the size buttons and keeps the size after a reload', async ({ page }) => {
  const title = `Sized image ${Date.now()}`
  await createNote(page, title)
  await pastePng(content(page))
  await expect(content(page)).toContainText('![pixel](attachment:')

  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.getByTestId('image-size').getByRole('button', { name: 'Large' }).click()

  await expect(content(page)).toContainText('![w:640 pixel](attachment:')
  await page.keyboard.press('ControlOrMeta+e')
  await expect(preview(page).locator('img[data-attachment-id]')).toHaveAttribute('width', '640')
  await reopen(page, title)
  await expect(preview(page).locator('img[data-attachment-id]')).toHaveAttribute('width', '640')
})

test('opens the viewer on a double-click, closes it with Escape and deletes the image', async ({ page }) => {
  const title = `Viewed image ${Date.now()}`
  await createNote(page, title)
  await pastePng(content(page), 'view me.png')
  await expect(content(page)).toContainText('![view me](attachment:')
  await page.keyboard.press('ControlOrMeta+e')
  const image = preview(page).locator('img[data-attachment-id]')
  await expectImageShown(image)
  const id = (await image.getAttribute('data-attachment-id')) ?? ''
  await expect.poll(() => attachmentStatus(page, id), { timeout: 30_000 }).toBe(200)

  await image.dblclick()
  const viewer = page.getByRole('dialog', { name: 'view me' })
  await expect(viewer).toBeVisible()
  await expect(viewer.locator('img')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(viewer).toBeHidden()

  // The browser puts the focus back before the dialog's `close` event empties the viewer:
  // wait for that event, or an early Enter is wiped by it.
  await expect(page.getByTestId('image-viewer').locator('h2')).toHaveCount(0)
  await expect(image).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(viewer).toBeVisible()
  await viewer.getByRole('button', { name: 'Delete the image' }).click()
  await viewer.getByRole('button', { name: 'Delete', exact: true }).click()

  await expect(preview(page).locator('img[data-attachment-id]')).toHaveCount(0)
  await expect.poll(() => attachmentStatus(page, id), { timeout: 30_000 }).toBe(404)
  await reopen(page, title)
  await expect(preview(page).locator('img[data-attachment-id]')).toHaveCount(0)
})
