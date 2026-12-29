import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'

/** Moving a note to the trash (issue #318): notice with Undo, next note, Restore in the note. */

const panel = (page: Page) => page.getByTestId('note-panel')
const title = (page: Page) => panel(page).getByRole('textbox', { name: 'Title' })
const row = (page: Page, name: string) => page.getByTestId('note-list').getByRole('button', { name })
const notice = (page: Page) => page.getByTestId('trash-notice')

async function createNote(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await expect(title(page)).toHaveValue('')
  await title(page).fill(name)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function moveToTrash(page: Page): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name: 'Move to trash' }).click()
}

test('a trashed note gives way to the next one, and Undo brings it back', async ({ page }) => {
  await signUp(page, 'trash')
  await createNote(page, 'First')
  await createNote(page, 'Second')

  await moveToTrash(page)

  await expect(notice(page)).toContainText('Note moved to trash')
  await expect(row(page, 'Second')).toBeHidden()
  await expect(title(page)).toHaveValue('First')

  await notice(page).getByRole('button', { name: 'Undo' }).click()

  await expect(notice(page)).toHaveText('')
  await expect(row(page, 'Second')).toBeVisible()
  await expect(title(page)).toHaveValue('Second')
  await page.reload()
  await expect(row(page, 'Second')).toBeVisible()
})

test('after the last note, the editor is empty; the trash keeps the title and offers Restore', async ({
  page,
}) => {
  await signUp(page, 'trash-last')
  await createNote(page, 'Draft')
  // Typed just before the move: not saved yet.
  await title(page).fill('Real title')
  await moveToTrash(page)
  await expect(panel(page)).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')

  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('button', { name: 'Trash' }).click()
  await row(page, 'Real title').click()
  await expect(title(page)).toHaveValue('Real title')
  await panel(page).getByRole('button', { name: 'Restore' }).click()

  await expect(page.getByText('The trash is empty.')).toBeVisible()
  await expect(title(page)).toBeEditable()
  await page.reload()
  await expect(row(page, 'Real title')).toBeVisible()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the notice stays clear of the new note button, and Undo reopens the note', async ({ page }) => {
    await signUp(page, 'trash-phone')
    await createNote(page, 'Only one')
    await moveToTrash(page)

    const button = page.getByRole('button', { name: 'New note', exact: true })
    await expect(button).toBeVisible()
    const [noticeBox, buttonBox] = [await notice(page).boundingBox(), await button.boundingBox()]
    expect((noticeBox?.y ?? 0) + (noticeBox?.height ?? 0)).toBeLessThanOrEqual(buttonBox?.y ?? 0)

    await notice(page).getByRole('button', { name: 'Undo' }).tap()
    await expect(title(page)).toHaveValue('Only one')
  })
})
