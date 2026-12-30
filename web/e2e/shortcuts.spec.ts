import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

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
  await openSettingsTab(page, 'Shortcuts')
  await expect(section(page)).toBeVisible()
}

test('a custom shortcut works at once and is kept after a reload', async ({ page }) => {
  await openShortcutSettings(page)
  await row(page, 'layout.toggleList')
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await row(page, 'layout.toggleList').getByLabel('New shortcut').press('ControlOrMeta+Shift+y')
  await row(page, 'layout.toggleList').getByRole('button', { name: 'Save' }).click()
  await expect(row(page, 'layout.toggleList')).toContainText('Custom')

  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+y')
  await expect(page.getByTestId('list-column')).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+y')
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
  await section(page).getByLabel('Search a command').fill('duplicate the note')
  await expect(section(page).locator('[data-command]')).toHaveCount(1)
  await expect(row(page, 'note.duplicate')).toBeVisible()
})

test('screen readers get the names of the keys, and texts follow the shortcut in effect', async ({
  page,
}) => {
  await openShortcutSettings(page)
  const template = row(page, 'template.new')
  await expect(template.getByText(/^(Control|Command) T$/)).toBeAttached()
  await template.getByRole('button', { name: /^Change the shortcut/ }).click()
  await template.getByLabel('New shortcut').press('ControlOrMeta+Shift+y')
  await template.getByRole('button', { name: 'Save' }).click()
  await expect(template.getByText(/^(Control|Command) Shift Y$/)).toBeAttached()

  await page.reload()
  await page
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: 'Notes' })
    .click()
  const templates = page.locator('#templates')
  await expect(templates).toContainText(/ready-made structure: (Ctrl\+Shift\+|⌘⇧)Y, or the button/)
  await expect(templates).toContainText(/template picker \((Ctrl\+Shift\+|⌘⇧)Y\)/)
})

test('a built-in key of the editor is changed, and stays so after a reload', async ({ page }) => {
  await openShortcutSettings(page)
  const undo = row(page, 'codemirror.undo')
  await undo.getByRole('button', { name: /^Change the shortcut/ }).click()
  await undo.getByLabel('New shortcut').press('ControlOrMeta+b')
  await expect(undo).toContainText('Already used by “Bold”')
  // Closed and opened again: keys pressed within a second make one sequence.
  await undo.getByLabel('New shortcut').press('Escape')
  await undo.getByRole('button', { name: /^Change the shortcut/ }).click()
  await undo.getByLabel('New shortcut').press('ControlOrMeta+Alt+z')
  await undo.getByRole('button', { name: 'Save' }).click()
  await expect(undo).toContainText('Custom')

  await page.getByRole('link', { name: 'Back to notes' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const content = page.getByTestId('note-panel').getByRole('textbox', { name: 'Content' })
  await content.click()
  await page.keyboard.type('kept')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(content).toHaveText('kept')
  await page.keyboard.press('ControlOrMeta+Alt+z')
  await expect(content).not.toContainText('kept')
})

/** Records a shortcut, one key after the other, for a command of the list. */
async function changeShortcut(page: Page, id: string, ...keys: string[]): Promise<void> {
  await row(page, id)
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  for (const key of keys) await row(page, id).getByLabel('New shortcut').press(key)
  await row(page, id).getByRole('button', { name: 'Save' }).click()
  await expect(row(page, id)).toContainText('Custom')
}

/** Replaces the shortcuts kept on the device, as an earlier version may have saved them. */
async function storeShortcuts(page: Page, overrides: Record<string, string[]>): Promise<void> {
  await page.evaluate((value) => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('shortcuts.overrides'))
    if (!key) throw new Error('No saved shortcuts')
    localStorage.setItem(key, value)
  }, JSON.stringify(overrides))
}

/** Writes in a new note, selects it all, and presses a key on it. */
async function pressOnNewNote(page: Page, key: string) {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const content = page.getByTestId('note-panel').getByRole('textbox', { name: 'Content' })
  await content.click()
  await page.keyboard.type('word')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press(key)
  return content
}

test('a default shortcut whose key was given to another command is not restored', async ({ page }) => {
  await openShortcutSettings(page)
  await changeShortcut(page, 'format.bold', 'ControlOrMeta+Alt+y')
  await changeShortcut(page, 'format.italic', 'ControlOrMeta+b', 'x')

  const restore = row(page, 'format.bold').getByRole('button', { name: /^Restore the default/ })
  await restore.click()
  await expect(row(page, 'format.bold').getByRole('alert')).toContainText('already used by “Italic”')
  await expect(row(page, 'format.bold')).toContainText('Custom')

  await row(page, 'format.italic')
    .getByRole('button', { name: /^Restore the default/ })
    .click()
  await expect(row(page, 'format.bold').getByRole('alert')).toBeHidden()
  await restore.click()
  await expect(row(page, 'format.bold')).not.toContainText('Custom')

  await page.getByRole('link', { name: 'Back to notes' }).click()
  await page.reload()
  await expect(await pressOnNewNote(page, 'ControlOrMeta+b')).toHaveText('**word**')
})

test('shortcuts saved with a key that also starts a sequence leave the editor working', async ({ page }) => {
  await openShortcutSettings(page)
  await changeShortcut(page, 'format.bold', 'ControlOrMeta+Alt+y')
  await changeShortcut(page, 'format.italic', 'ControlOrMeta+b', 'x')
  // What restoring the default left on the device before it was refused.
  await storeShortcuts(page, { 'format.italic': ['mod+b x'] })

  await page.goto('/')
  await page.reload()
  await expect(await pressOnNewNote(page, 'ControlOrMeta+b')).toHaveText('**word**')
})

test('Alt+F10 leads to the toolbars and cannot start a shortcut', async ({ page }) => {
  await openShortcutSettings(page)
  const bold = row(page, 'format.bold')
  await bold.getByRole('button', { name: /^Change the shortcut/ }).click()
  await bold.getByLabel('New shortcut').press('Alt+F10')
  await expect(bold.getByRole('status')).toContainText('toolbars')
  await expect(bold.getByRole('button', { name: 'Save' })).toBeDisabled()
  await bold.getByLabel('New shortcut').press('x')
  await expect(bold.getByRole('status')).toContainText('toolbars')
  await expect(bold.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('a saved shortcut that starts with Alt+F10 leaves the editor working', async ({ page }) => {
  await openShortcutSettings(page)
  await changeShortcut(page, 'format.bold', 'ControlOrMeta+Alt+y')
  await storeShortcuts(page, { 'format.bold': ['alt+f10 x'] })

  await page.goto('/')
  await page.reload()
  await expect(await pressOnNewNote(page, 'ControlOrMeta+b')).toHaveText('**word**')
  await page.keyboard.press('Alt+F10')
  await expect(
    page.getByRole('toolbar', { name: 'Formatting (Alt+F10)' }).getByRole('button').first()
  ).toBeFocused()
})
