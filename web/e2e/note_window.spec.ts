import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { dropOnDisk } from './file_drop'
import { expectImageShown } from './image'
import { signUp } from './session'
import { expectPushed } from './synced'

/**
 * The note window of the desktop app (SPEC §8.10, issue #107) is the same
 * SPA on `/note-window`. A second tab of the same browser plays it here:
 * same origin, so same local database, session and sync, as in the app.
 * The native part (Cmd/Ctrl+Shift+N, the window itself) only exists in the
 * desktop build.
 */

const photo = fileURLToPath(new URL('./fixtures/import/photo.png', import.meta.url))

const syncTimeout = { timeout: 20_000 }

const panel = (page: Page) => page.getByTestId('note-panel')
const titleField = (page: Page) => panel(page).getByRole('textbox', { name: 'Title' })
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })

test('a note window creates a note, shares it live with the main window and keeps it after a reload', async ({
  page,
}) => {
  await signUp(page, 'note-window')
  const noteWindow = await page.context().newPage()

  await noteWindow.goto('/note-window')
  await expect(noteWindow).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await titleField(noteWindow).fill('From the note window')
  await content(noteWindow).click()
  await noteWindow.keyboard.insertText('Written in its own window')

  // The main window sees it at once: same local database, live queries across tabs.
  const inList = page.getByTestId('note-list').getByRole('button', { name: 'From the note window' })
  await expect(inList).toBeVisible()
  await expect(noteWindow.getByTestId('sidebar-column')).toHaveCount(0)
  await expect(noteWindow).toHaveTitle('From the note window')

  // One of the two windows syncs it (they take turns through a Web Lock).
  await expect(panel(noteWindow)).toHaveAttribute('data-saved', 'true')
  await expectPushed(page)
  await expect(noteWindow.getByTestId('sync-state')).toHaveText('Synced', syncTimeout)

  await noteWindow.reload()
  await expect(titleField(noteWindow)).toHaveValue('From the note window')
  await expect(content(noteWindow)).toHaveText('Written in its own window')
})

test('an edit in the main window reaches the note window of the same note', async ({ page }) => {
  await signUp(page, 'note-window-edit')
  const noteWindow = await page.context().newPage()
  await noteWindow.goto('/note-window')
  await expect(noteWindow).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await titleField(noteWindow).fill('Shared draft')

  await page.getByTestId('note-list').getByRole('button', { name: 'Shared draft' }).click()
  await content(page).click()
  await page.keyboard.insertText('Typed in the main window')

  await expect(content(noteWindow)).toHaveText('Typed in the main window')
})

test('an image dropped on the note window joins the note, beside the editor it leaves the page alone', async ({
  page,
}) => {
  await signUp(page, 'note-window-drop')
  const noteWindow = await page.context().newPage()
  await noteWindow.goto('/note-window')
  await expect(noteWindow).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await titleField(noteWindow).fill('Dropped photo')
  await expect(content(noteWindow)).toBeVisible()
  const address = noteWindow.url()

  await dropOnDisk(noteWindow, noteWindow.getByTestId('sync-state'), [photo])

  await expect(titleField(noteWindow)).toHaveValue('Dropped photo')
  await expect(content(noteWindow)).toHaveText('')
  expect(noteWindow.url()).toBe(address)

  await dropOnDisk(noteWindow, content(noteWindow), [photo])

  await expect(content(noteWindow)).toContainText('![photo](attachment:')
  await expect(panel(noteWindow)).toHaveAttribute('data-saved', 'true')
  await noteWindow.reload()
  await expect(content(noteWindow)).toContainText('![photo](attachment:')
  await panel(noteWindow).getByRole('button', { name: 'Preview only' }).click()
  await expectImageShown(panel(noteWindow).getByTestId('note-preview').locator('img[data-attachment-id]'))
})
