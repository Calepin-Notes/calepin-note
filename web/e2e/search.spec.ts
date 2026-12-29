import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/**
 * One account for the file (registration is rate limited). Each test uses
 * its own word so that notes left by an earlier test never match.
 */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'search')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
})

const panel = (page: Page) => page.getByTestId('note-panel')
const noteList = (page: Page) => page.getByTestId('note-list')
const searchField = (page: Page) => page.getByRole('textbox', { name: 'Search notes' })
const listedTitles = (page: Page) => noteList(page).getByTestId('note-item').getByRole('button').first()

function uniqueWord(): string {
  return `zq${Date.now().toString(36)}${Math.round(Math.random() * 1e4)}`
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const titleField = panel(page).getByRole('textbox', { name: 'Title' })
  await expect(titleField).toBeFocused()
  await titleField.fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).fill(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function addTag(page: Page, name: string): Promise<void> {
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill(name)
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')
  await expect(panel(page).getByTestId('note-tags')).toContainText(`#${name}`)
}

test('searches with a qualifier, a phrase and an exclusion, highlights, and works again after a reload', async ({
  page,
}) => {
  const word = uniqueWord()
  await createNote(page, `${word} roadmap`, `Plan the product launch for the café.\n\n${word} details`)
  await addTag(page, 'work')
  await createNote(page, `${word} groceries`, `Coffee and bread for the launch party. ${word}`)
  await createNote(page, `${word} holiday`, `Beach and mountains ${word}`)

  await searchField(page).fill(`${word} tag:work`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} roadmap`)

  await searchField(page).fill(`${word} "launch party"`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} groceries`)
  await expect(noteList(page).getByTestId('note-excerpt').getByTestId('search-highlight')).toHaveText([
    'launch party',
    word,
  ])

  await searchField(page).fill(`${word} -beach -tag:work`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(listedTitles(page)).toContainText(`${word} groceries`)
  await expect(listedTitles(page).getByTestId('search-highlight')).toHaveText(word)

  await page.reload()
  await expect(searchField(page)).toHaveValue('')
  await searchField(page).fill(`cafe ${word}`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} roadmap`)
})

test('says when nothing matches, and Escape or the clear button empties the field', async ({ page }) => {
  const word = uniqueWord()
  await createNote(page, `${word} note`, 'Some text')

  await searchField(page).fill(`${word} -note`)
  await expect(page.getByTestId('note-list-empty')).toContainText(`No notes match “${word} -note”.`)

  await searchField(page).press('Escape')
  await expect(searchField(page)).toHaveValue('')
  await expect(page.getByTestId('note-list')).toBeVisible()

  await searchField(page).fill(word)
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(searchField(page)).toHaveValue('')
})

test('keeps the query across views and marks the terms in the preview', async ({ page }) => {
  const word = uniqueWord()
  await createNote(page, `${word} plan`, `First line\n\nThe ${word} appears here`)

  await searchField(page).fill(word)
  await page
    .getByRole('navigation', { name: 'Sidebar' })
    .getByRole('button', { name: /^Trash/ })
    .click()
  await expect(searchField(page)).toHaveValue(word)
  await expect(page.getByTestId('note-list-empty')).toBeVisible()
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('button', { name: 'All notes' }).click()
  await expect(page.getByTestId('note-item')).toHaveCount(1)

  await noteList(page)
    .getByRole('button', { name: `${word} plan` })
    .click()
  await page.getByRole('button', { name: 'Preview only (Ctrl/Cmd+E)' }).click()
  await expect(panel(page).getByTestId('note-preview')).toContainText(`The ${word} appears here`)
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.get('note-search')?.size ?? 0))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Editor only' }).click()
})

test('the search shortcut puts the focus in the search field', async ({ page }) => {
  await page.getByTestId('note-list').click()
  await page.keyboard.press('ControlOrMeta+Shift+f')
  await expect(searchField(page)).toBeFocused()
})
