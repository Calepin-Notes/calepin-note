import { expect, test, type Locator, type Page } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/** Badge, search field and choice cards shared by every screen (issue #303). */

async function expectReadable(page: Page, badges: readonly Locator[]): Promise<void> {
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    for (const badge of badges) {
      expect(await drawnContrast(badge, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
    }
  }
}

test('the badges of a note and of the settings are readable in every theme', async ({ page }) => {
  await signUp(page, 'badges')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('combobox', { name: 'Tags' }).fill('draft')
  await panel.getByRole('combobox', { name: 'Tags' }).press('Enter')
  const tag = panel.getByTestId('note-tags').getByText('#draft')
  await expectReadable(page, [tag])

  await openSettingsTab(page, 'Notes')
  await page.getByTestId('gallery-entry').first().getByRole('button', { name: 'Add' }).click()
  const added = page.getByTestId('gallery-added').first()
  await expect(added).toHaveText('Added')
  await expectReadable(page, [added, page.getByTestId('storage-persistence-state')])
})

test('the note search shows its focus, empties with its button and keeps the focus', async ({ page }) => {
  await signUp(page, 'search-field')
  const search = page.getByTestId('note-search')
  const field = search.getByRole('textbox')

  await field.click()
  await field.fill('nothing like this')
  const frame = field.locator('..')
  expect(await frame.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid')
  await search.getByRole('button').click()

  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
})

test('arrows move the choice of a notebook icon, kept after a reload', async ({ page }) => {
  await signUp(page, 'icon-tile')
  const sidebar = page.getByRole('navigation', { name: 'Sidebar' })
  await sidebar.getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').first().fill('Travels')
  const icons = dialog.getByRole('group', { name: 'Icon' }).getByRole('radio')
  await icons.nth(1).click()
  await icons.nth(1).press('ArrowRight')
  await expect(icons.nth(2)).toBeChecked()
  await dialog.getByRole('button', { name: 'Create' }).click()

  await expect(sidebar.getByText('Travels')).toBeVisible()
  await page.reload()
  await expect(sidebar.getByText('Travels')).toBeVisible()
})
