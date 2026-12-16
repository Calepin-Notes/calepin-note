import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'

/**
 * Dragging a note out of the list (SPEC §8.10, issue #108) drops a Markdown
 * link to it in another app: `[Title](calepin://note/<id>)`. Another app
 * cannot take part in a test: the drag start is dispatched with a
 * DataTransfer and its plain text read back, which is what a terminal or an
 * editor receives.
 */

const noteList = (page: Page) => page.getByTestId('note-list')
const panel = (page: Page) => page.getByTestId('note-panel')

/** The plain text a drag of the row of `title` carries. */
function dragText(page: Page, title: string): Promise<string> {
  return page
    .getByTestId('note-item')
    .filter({ hasText: title })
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
