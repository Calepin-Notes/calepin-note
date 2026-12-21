import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'

/**
 * Dragging a note out of the list (SPEC §8.10, issue #108) drops a Markdown
 * link to it in another app: `[Title](calepin://note/<id>)`, or its Markdown
with Option/Alt held (issue #256, to hand instructions to Claude); a notebook out
 * of the sidebar drops its name and id (issue #206). Another app
 * cannot take part in a test: the drag start is dispatched with a
 * DataTransfer and its plain text read back, which is what a terminal or an
 * editor receives.
 */

const noteList = (page: Page) => page.getByTestId('note-list')
const panel = (page: Page) => page.getByTestId('note-panel')

/** The plain text a drag of the row (`testId`) showing `text` carries. */
function dragText(page: Page, text: string, testId = 'note-item'): Promise<string> {
  return page
    .getByTestId(testId)
    .filter({ hasText: text })
    .evaluate((row) => {
      const dataTransfer = new DataTransfer()
      row.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true, cancelable: true }))
      return dataTransfer.getData('text/plain')
    })
}

test('dragging a note out drops a Markdown link to it, also after a reload', async ({ page }) => {
  await signUp(page, 'note-drag')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const titleField = panel(page).getByRole('textbox', { name: 'Title' })
  await expect(titleField).toBeFocused()
  await titleField.fill('Dragged [out]')
  await expect(noteList(page).getByRole('button', { name: 'Dragged [out]' })).toBeVisible()

  const link = await dragText(page, 'Dragged [out]')

  expect(link).toMatch(/^\[Dragged \\\[out\\\]\]\(calepin:\/\/note\/[0-9a-f-]{36}\)$/)

  // The note comes back from the local database with the same id.
  await page.reload()
  await expect(noteList(page).getByRole('button', { name: 'Dragged [out]' })).toBeVisible()
  expect(await dragText(page, 'Dragged [out]')).toBe(link)
})

/**
 * The plain text an Option/Alt drag of the row showing `text` carries, once
 * the pointer went down on it (the press reads the note's body).
 */
async function altDragText(page: Page, text: string): Promise<string> {
  const row = page.getByTestId('note-item').filter({ hasText: text })
  await row.dispatchEvent('pointerdown')
  let dropped = ''
  await expect
    .poll(async () => {
      dropped = await row.evaluate((element) => {
        const dataTransfer = new DataTransfer()
        element.dispatchEvent(
          new DragEvent('dragstart', { dataTransfer, altKey: true, bubbles: true, cancelable: true })
        )
        return dataTransfer.getData('text/plain')
      })
      return dropped.startsWith('#')
    })
    .toBe(true)
  return dropped
}

test('dragging a note out with Option/Alt drops its Markdown, also after a reload', async ({ page }) => {
  await signUp(page, 'note-drag-markdown')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Session')
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText('Run the tests, then open a PR.')
  await expect(noteList(page).getByRole('button', { name: 'Session' })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  expect(await altDragText(page, 'Session')).toBe('# Session\n\nRun the tests, then open a PR.')

  // The body comes back from the local database.
  await page.reload()
  await expect(noteList(page).getByRole('button', { name: 'Session' })).toBeVisible()
  expect(await altDragText(page, 'Session')).toBe('# Session\n\nRun the tests, then open a PR.')
})

test('dragging a notebook out drops its name and id, also after a reload', async ({ page }) => {
  await signUp(page, 'notebook-drag')
  await page.getByTestId('sidebar-column').getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill('Projects')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('notebook-row').filter({ hasText: 'Projects' })).toBeVisible()

  const text = await dragText(page, 'Projects', 'notebook-row')

  expect(text).toMatch(/^Projects \(notebook [0-9a-f-]{36}\)$/)

  // The notebook comes back from the local database with the same id.
  await page.reload()
  await expect(page.getByTestId('notebook-row').filter({ hasText: 'Projects' })).toBeVisible()
  expect(await dragText(page, 'Projects', 'notebook-row')).toBe(text)
})
