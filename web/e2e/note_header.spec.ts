import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

/** What stands above the text of a note is short: one row of actions, one of fields (issue #308). */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'note-header')
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const header = (page: Page) => page.getByTestId('editor-header')
const notebook = (page: Page) => panel(page).getByRole('button', { name: /^Notebook/ })
const status = (page: Page) => panel(page).getByRole('combobox', { name: 'Status' })
const tags = (page: Page) => panel(page).getByRole('combobox', { name: 'Tags' })
const firstLine = (page: Page) => panel(page).locator('.cm-line').first()

const top = async (locator: Locator) => (await locator.boundingBox())?.y ?? Number.NaN
const middle = async (locator: Locator) => {
  const box = await locator.boundingBox()
  return box ? Math.round(box.y + box.height / 2) : Number.NaN
}

async function writeNote(page: Page, title: string): Promise<void> {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).fill('First line')
}

test.describe('at 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the text starts in the top third, under one row of actions and one of fields', async ({ page }) => {
    await writeNote(page, 'Short header')
    await tags(page).fill('work')
    await tags(page).press('Enter')
    await expect(panel(page).getByTestId('note-tags')).toContainText('#work')

    // The e-mail banner of an unverified account is there too.
    await expect.poll(() => top(firstLine(page))).toBeLessThan(800 / 3)
    const row = await middle(notebook(page))
    expect(await middle(status(page))).toBe(row)
    expect(await middle(tags(page))).toBe(row)
    expect(await middle(page.getByRole('button', { name: 'Hide note list' }))).toBe(
      await middle(header(page).getByRole('button', { name: /^Note actions/ }))
    )
  })

  test('the three fields change in place, and the change is kept after a reload', async ({ page }) => {
    await writeNote(page, 'Fields in place')

    await status(page).selectOption({ label: 'Active' })
    await tags(page).fill('home')
    await tags(page).press('Enter')
    await expect(panel(page).getByTestId('note-tags')).toContainText('#home')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await page.reload()
    await page.getByTestId('note-list').getByRole('button', { name: 'Fields in place' }).click()

    await expect(notebook(page)).toContainText('Inbox')
    await expect(status(page)).toHaveValue('active')
    await expect(panel(page).getByTestId('note-tags')).toContainText('#home')
  })
})

test('the note list can be shown again without an open note', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByText('Select a note or create a new one.')).toBeVisible()

  await page.getByRole('button', { name: 'Hide note list' }).click()
  await expect(page.getByTestId('list-column')).toBeHidden()
  await page.getByRole('button', { name: 'Show note list' }).click()

  await expect(page.getByTestId('list-column')).toBeVisible()
})
