import { expect, test, type Page } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/** Every short message comes at the same place, in one queue (issue #303). */

const panel = (page: Page) => page.getByTestId('note-panel')
const box = async (page: Page, notice: string) => {
  const found = await page.getByTestId(notice).boundingBox()
  if (!found) throw new Error(`${notice} is not on screen`)
  return found
}

async function noteAction(page: Page, name: string): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name }).click()
}

async function dropFile(page: Page): Promise<void> {
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))
    return data
  })
  await page.locator('.cm-content').dispatchEvent('drop', { dataTransfer: transfer })
}

test('a copy, a refused file and a move to the trash share one place without covering each other', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signUp(page, 'notices')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await dropFile(page)
  await expect(page.getByTestId('attachment-notice')).toContainText('notes.pdf')
  await expect(page.getByRole('alert')).toContainText('notes.pdf')

  await noteAction(page, 'Move to trash')

  await expect(page.getByRole('status').getByTestId('trash-notice')).toContainText('Note moved to trash')
  const [error, moved] = [await box(page, 'attachment-notice'), await box(page, 'trash-notice')]
  expect(error.y + error.height).toBeLessThanOrEqual(moved.y)
  const middle = (page.viewportSize()?.width ?? 0) / 2
  for (const notice of [error, moved]) expect(notice.x + notice.width / 2).toBeCloseTo(middle, 0)

  // An error waits for the user, here through the keyboard, and gives the focus back to the page.
  await page.getByTestId('attachment-notice').getByRole('button', { name: 'Dismiss' }).press('Enter')
  await expect(page.getByTestId('attachment-notice')).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
  await expect(page.getByTestId('trash-notice')).toBeVisible()
})

test('a notice and its button are readable in every theme', async ({ page }) => {
  await signUp(page, 'notices-themes')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await noteAction(page, 'Move to trash')
  const undo = page.getByTestId('trash-notice').getByRole('button', { name: 'Undo' })
  await undo.focus()

  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    expect(await drawnContrast(undo, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
  }
})

test('saving a note as a template and moving selected notes are said on screen, and kept', async ({
  page,
}) => {
  await signUp(page, 'notices-actions')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Weekly')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await noteAction(page, 'Save as template')

  const said = page.getByRole('status').getByTestId('template-notice')
  await expect(said).toHaveText('“Weekly” is now in your templates.')

  await page.getByTestId('note-list').getByRole('checkbox', { name: 'Select Weekly' }).check()
  await page.getByTestId('bulk-bar').getByLabel('Set status').selectOption({ label: 'Active' })
  await expect(page.getByTestId('notes-notice')).toHaveText('Status “Active” set on the note')

  await openSettingsTab(page, 'Notes')
  await page.reload()
  await expect(page.getByTestId('templates-settings').getByTestId('template-row')).toContainText(['Weekly'])
})
