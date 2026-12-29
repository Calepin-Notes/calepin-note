import { expect, test } from '@playwright/test'
import { signUp } from './session'

/** Empty note list and empty editor pane (issue #322): what goes there, and the action that fills it. */

test('an empty list and an empty editor each offer to create a note', async ({ page }) => {
  await signUp(page, 'empty')
  const list = page.getByTestId('note-list-empty')
  const editor = page.getByTestId('note-panel-empty')
  await expect(list).toContainText('No notes here yet.')
  await expect(editor.getByRole('button', { name: 'Create a note' })).toBeVisible()

  await page.getByTestId('notebook-tree').getByText('Inbox').click()
  await expect(list).toContainText('This notebook is empty.')
  await list.getByRole('button', { name: 'Create a note' }).click()
  const title = page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' })
  await title.fill('First note')

  await expect(list).toBeHidden()
  const row = page.getByTestId('note-list').getByRole('button', { name: 'First note' })
  await expect(row).toBeVisible()
  await page.reload()
  await expect(row).toBeVisible()
  await expect(editor).toBeVisible()
})

test('an empty list leads to the import, a search without results can be cleared', async ({ page }) => {
  await signUp(page, 'empty-import')
  const list = page.getByTestId('note-list-empty')

  await page.getByTestId('note-search').getByRole('textbox').fill('nowhere')
  await expect(list).toContainText('No notes match “nowhere”.')
  await list.getByRole('button', { name: 'Clear the search' }).click()
  await list.getByRole('link', { name: 'Import notes' }).click()

  await expect(page).toHaveURL(/\/settings\/notes/)
  await expect(page.getByRole('heading', { name: 'Import' })).toBeVisible()
})
