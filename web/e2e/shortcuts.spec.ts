import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'shortcuts')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const section = (page: Page) => page.getByTestId('shortcuts-section')
const row = (page: Page, id: string) => section(page).locator(`[data-command="${id}"]`)

async function openShortcutSettings(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Settings' }).click()
  await expect(section(page)).toBeVisible()
}

test('a custom shortcut works at once and is kept after a reload', async ({ page }) => {
  await openShortcutSettings(page)
  await row(page, 'layout.toggleList')
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await row(page, 'layout.toggleList').getByLabel('New shortcut').press('ControlOrMeta+Shift+l')
  await row(page, 'layout.toggleList').getByRole('button', { name: 'Save' }).click()
  await expect(row(page, 'layout.toggleList')).toContainText('Custom')

  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+l')
  await expect(page.getByTestId('list-column')).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+l')
  await expect(page.getByTestId('list-column')).toBeVisible()
  await openShortcutSettings(page)
  await expect(row(page, 'layout.toggleList')).toContainText('Custom')

  await row(page, 'layout.toggleList')
    .getByRole('button', { name: /^Restore the default/ })
    .click()
  await expect(row(page, 'layout.toggleList')).toContainText('No shortcut')
})

test('names the command already using a shortcut', async ({ page }) => {
  await openShortcutSettings(page)
  await row(page, 'format.bold')
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await row(page, 'format.bold').getByLabel('New shortcut').press('ControlOrMeta+k')

  await expect(row(page, 'format.bold')).toContainText('Already used by “Open the command palette”')
  await expect(row(page, 'format.bold').getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('a two-key sequence goes to the trash and back', async ({ page }) => {
  await page.getByTestId('list-title').click()
  await page.keyboard.press('g')
  await page.keyboard.press('t')
  await expect(page.getByTestId('list-title')).toHaveText('Trash')

  await page.keyboard.press('g')
  await page.keyboard.press('a')
  await expect(page.getByTestId('list-title')).toHaveText('All notes')
})

test('the shortcut list opens from the palette and can be searched', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('dialog', { name: 'Command palette' }).getByRole('combobox').fill('>keyboard')
  await page.keyboard.press('Enter')

  await expect(section(page)).toBeInViewport()
  await section(page).getByLabel('Search a command').fill('dupl')
  await expect(section(page).locator('[data-command]')).toHaveCount(1)
  await expect(row(page, 'note.duplicate')).toBeVisible()
})

test('Ctrl/Cmd+Alt+B hides the sidebar, kept hidden after a reload', async ({ page }) => {
  await page.getByTestId('list-title').click()
  await page.keyboard.press('ControlOrMeta+Alt+b')
  await expect(page.getByTestId('sidebar-column')).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await expect(page.getByTestId('sidebar-column')).toBeHidden()
  await page.keyboard.press('ControlOrMeta+Alt+b')
  await expect(page.getByTestId('sidebar-column')).toBeVisible()
})

test('Ctrl/Cmd+K closes the open palette', async ({ page }) => {
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await page.keyboard.press('ControlOrMeta+k')
  await expect(palette.getByRole('combobox')).toBeFocused()

  await page.keyboard.press('ControlOrMeta+k')

  await expect(palette).toBeHidden()
})

test('refuses a key kept for editing, such as copy', async ({ page }) => {
  await openShortcutSettings(page)
  await row(page, 'layout.toggleList')
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await row(page, 'layout.toggleList').getByLabel('New shortcut').press('ControlOrMeta+c')

  await expect(row(page, 'layout.toggleList')).toContainText('kept for editing or by the browser')
  await expect(row(page, 'layout.toggleList').getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('saving a shortcut gives the focus back to its Change button', async ({ page }) => {
  await openShortcutSettings(page)
  const change = row(page, 'layout.toggleList').getByRole('button', { name: /^Change the shortcut/ })
  await change.click()
  await row(page, 'layout.toggleList').getByLabel('New shortcut').press('ControlOrMeta+Shift+l')
  await row(page, 'layout.toggleList').getByRole('button', { name: 'Save' }).click()

  await expect(change).toBeFocused()
})

/** Records `keys` for the command `id` in the shortcut list. */
async function recordShortcut(page: Page, id: string, keys: string): Promise<void> {
  await row(page, id)
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await row(page, id).getByLabel('New shortcut').press(keys)
  await row(page, id).getByRole('button', { name: 'Save' }).click()
  await expect(row(page, id)).toContainText('Custom')
}

test('cannot restore a default another command took, even after a reload', async ({ page }) => {
  await openShortcutSettings(page)
  await recordShortcut(page, 'note.duplicate', 'ControlOrMeta+Shift+u')
  await recordShortcut(page, 'view.trash', 'ControlOrMeta+d')

  await page.reload()
  await expect(section(page)).toBeVisible()

  const restore = row(page, 'note.duplicate').getByRole('button', { name: /^Restore the default/ })
  await expect(restore).toBeDisabled()
  await expect(row(page, 'note.duplicate')).toContainText(
    'Cannot restore: its default shortcut is now used by “Go to the trash”'
  )
})
