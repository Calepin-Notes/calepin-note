import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'palette')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const palette = (page: Page) => page.getByRole('dialog', { name: 'Command palette' })
const search = (page: Page) => palette(page).getByRole('combobox')
const panel = (page: Page) => page.getByTestId('note-panel')
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const noteList = (page: Page) => page.getByTestId('note-list')

async function openPalette(page: Page, query: string): Promise<void> {
  await page.keyboard.press('ControlOrMeta+k')
  await expect(search(page)).toBeFocused()
  await search(page).fill(query)
}

test('opens with Ctrl/Cmd+K, runs a command and keeps its effect after a reload', async ({ page }) => {
  await openPalette(page, '>sidebar')
  await expect(palette(page).getByRole('option').first()).toContainText('Show or hide the sidebar')
  await page.keyboard.press('Enter')

  await expect(palette(page)).toBeHidden()
  await expect(page.getByTestId('sidebar-column')).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await expect(page.getByTestId('sidebar-column')).toBeHidden()
  await openPalette(page, '>sidebar')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('sidebar-column')).toBeVisible()
})

test('closes with Escape without doing anything', async ({ page }) => {
  await openPalette(page, '>trash')
  await page.keyboard.press('Escape')
  await expect(palette(page)).toBeHidden()
  await expect(page.getByTestId('list-title')).toHaveText('All notes')
})

test('jumps to a notebook found by fuzzy search', async ({ page }) => {
  await page.getByTestId('list-title').click()
  await page.keyboard.press('g')
  await page.keyboard.press('t')
  await expect(page.getByTestId('list-title')).toHaveText('Trash')

  await openPalette(page, '/inbx')
  await palette(page).getByRole('option', { name: /Inbox/ }).click()

  await expect(page.getByTestId('list-title')).toHaveText('Inbox')
  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

test('jumps to a heading and a task of the open note', async ({ page }) => {
  const title = `Palette sections ${Date.now()}`
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  const filler = Array.from({ length: 80 }, (_, index) => `Line ${index + 1}`).join('\n\n')
  await page.keyboard.insertText(`# Alpha\n\n${filler}\n\n## Omega\n\n- [ ] buy milk\n`)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.keyboard.press('ControlOrMeta+e')
  await expect(preview(page).getByRole('heading', { name: 'Alpha' })).toBeInViewport()

  await openPalette(page, '@omga')
  await palette(page).getByRole('option', { name: /Omega/ }).click()
  await expect(preview(page).getByRole('heading', { name: 'Omega' })).toBeInViewport()

  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(preview(page).getByRole('heading', { name: 'Alpha' })).toBeInViewport()
  await openPalette(page, '@buy')
  await page.keyboard.press('Enter')
  await expect(preview(page).getByRole('checkbox')).toBeInViewport()
})

test("runs the editor's commands on the open note, only while it is edited", async ({ page }) => {
  const title = `Palette editor ${Date.now()}`
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content.click()
  await page.keyboard.insertText('pear\napple')
  await page.keyboard.press('ControlOrMeta+a')

  await openPalette(page, '>sort')
  await expect(palette(page).getByRole('option', { name: /Sort/ }).first()).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(palette(page)).toBeHidden()
  await expect(content).toBeFocused()
  await expect(content.locator('.cm-line')).toHaveText(['apple', 'pear'])
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(content.locator('.cm-line')).toHaveText(['apple', 'pear'])

  await page.keyboard.press('ControlOrMeta+e')
  await expect(preview(page)).toBeVisible()
  await expect(content).toBeHidden()
  await openPalette(page, '>bold')
  await expect(palette(page).getByRole('option', { name: /^Bold/ })).toHaveCount(0)
})
