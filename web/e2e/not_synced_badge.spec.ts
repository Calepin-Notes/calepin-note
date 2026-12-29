import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'
import { expectPushed } from './synced'

/** What the server refused is marked where it is: note list and sidebar (issue #15). */

const syncTimeout = { timeout: 20_000 }
const panel = (page: Page) => page.getByTestId('note-panel')
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const badge = 'not-synced-badge'

/** The server refuses every change, one by one: the engine splits a refused batch. */
async function refusePushes(page: Page): Promise<void> {
  await page.route('**/api/sync/push', (route) =>
    route.fulfill({ status: 400, json: { code: 'E_BAD_REQUEST', message: 'refused' } })
  )
}

async function writeNote(page: Page, title: string): Promise<void> {
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function createNotebook(page: Page, name: string): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

test('a refused note, notebook and tag are marked, also after a reload, until the server takes them', async ({
  page,
}) => {
  await signUp(page, 'not-synced')
  await expectPushed(page)
  await refusePushes(page)
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await writeNote(page, 'Packing list')
  const tagField = panel(page).getByRole('combobox', { name: 'Tags' })
  await tagField.fill('summer')
  await tagField.press('Enter')
  // Last: a note written in it would stay refused as long as it is.
  await createNotebook(page, 'Travel')
  await sidebar(page).getByTestId('notebook-tree').getByText('Inbox').click()

  const note = page.getByTestId('note-item').filter({ hasText: 'Packing list' })
  const notebook = sidebar(page).getByRole('treeitem', { name: /^Travel Not synced/ })
  const tag = sidebar(page).getByRole('listitem').filter({ hasText: 'summer' })
  await expect(note.getByTestId(badge)).toHaveText('Not synced', syncTimeout)
  await expect(notebook.getByTestId(badge)).toBeVisible()
  await expect(tag.getByTestId(badge)).toBeVisible()
  // What was synced before is not marked.
  await expect(
    sidebar(page)
      .getByRole('treeitem', { name: /^Inbox/ })
      .getByTestId(badge)
  ).toHaveCount(0)

  await page.reload()
  await expect(note.getByTestId(badge)).toHaveText('Not synced')
  await expect(notebook.getByTestId(badge)).toBeVisible()

  // Accepted again: editing the note sends it, its badge goes.
  await page.unrouteAll()
  await note.getByRole('button', { name: 'Packing list' }).click()
  await writeNote(page, 'Packing list, final')
  const renamed = page.getByTestId('note-item').filter({ hasText: 'Packing list, final' })
  await expect(renamed.getByTestId(badge)).toHaveCount(0, syncTimeout)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the note list says it too', async ({ page }) => {
    await signUp(page, 'not-synced-phone')
    await refusePushes(page)
    await page.getByRole('button', { name: 'New note', exact: true }).click()
    await writeNote(page, 'Packing list')
    await page.getByRole('button', { name: 'Back to notes' }).click()

    const note = page.getByTestId('note-item').filter({ hasText: 'Packing list' })
    await expect(note.getByTestId(badge)).toHaveText('Not synced', syncTimeout)
  })
})
