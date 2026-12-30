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

test('finds a phrase cut by bold or a link in the list, and again after a reload', async ({ page }) => {
  const word = uniqueWord()
  await createNote(page, `${word} bold`, `The ${word} **party** is on`)
  await createNote(page, `${word} link`, `The [${word}](https://example.com) party is on`)
  await createNote(page, `${word} other`, `The ${word} of the party`)
  const marks = noteList(page).getByTestId('note-excerpt').getByTestId('search-highlight')

  await searchField(page).fill(`"${word} party"`)
  await expect(page.getByTestId('note-item')).toHaveCount(2)
  await expect(marks).toHaveText([`${word} party`, `${word} party`])

  await searchField(page).fill(`"${word} **party"`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} bold`)

  await searchField(page).fill(`${word} -"${word} party"`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} other`)

  await page.reload()
  await searchField(page).fill(`"${word} party"`)
  await expect(page.getByTestId('note-item')).toHaveCount(2)
  await expect(marks).toHaveText([`${word} party`, `${word} party`])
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
  await page.getByRole('button', { name: 'Preview only' }).click()
  await expect(panel(page).getByTestId('note-preview')).toContainText(`The ${word} appears here`)
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.get('note-search')?.size ?? 0))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Editor only' }).click()
})

/** Texts marked in the preview under a highlight name (CSS Custom Highlight API). */
function markedTexts(page: Page, name: string): Promise<string[]> {
  return page.evaluate(
    (key) => [...(CSS.highlights.get(key) ?? [])].map((range) => (range as Range).toString()),
    name
  )
}

test('marks phrases cut by formatting in the preview, and steps through them', async ({ page }) => {
  const word = uniqueWord()
  await createNote(
    page,
    `${word} party`,
    `${word} launch **party**\n\nThe [${word} launch](https://example.com) party\n\n\`\`\`ts\nconst ${word} = 42\n\`\`\``
  )

  // From the list: the colors of the code cut the phrase into several pieces.
  await searchField(page).fill(`"const ${word} = 42"`)
  await expect(page.getByTestId('note-item')).toHaveCount(1)
  await page.getByRole('button', { name: 'Preview only' }).click()
  const preview = panel(page).getByTestId('note-preview')
  await expect(preview.locator('pre code [class^="syntax-"]').first()).toBeVisible()
  await expect.poll(() => markedTexts(page, 'note-search')).toEqual([`const ${word} = 42`])
  await searchField(page).fill('')

  // From the preview's own field: bold and a link cut the phrase.
  await preview.getByRole('button', { name: 'Find in preview' }).click()
  const find = preview.getByTestId('preview-search')
  await find.getByRole('textbox').fill(`${word} launch party`)
  await expect(find).toContainText('1 of 2')
  expect(await markedTexts(page, 'preview-search')).toEqual([`${word} launch party`, `${word} launch party`])
  await find.getByRole('button', { name: 'Next match' }).click()
  await expect(find).toContainText('2 of 2')
  expect(await markedTexts(page, 'preview-search-current')).toEqual([`${word} launch party`])
  await find.getByRole('button', { name: 'Next match' }).click()
  await expect(find).toContainText('1 of 2')

  // The body is stored as written: the same phrase is found again after a reload.
  await page.reload()
  await noteList(page)
    .getByRole('button', { name: `${word} party` })
    .click()
  await preview.getByRole('button', { name: 'Find in preview' }).click()
  await find.getByRole('textbox').fill(`${word} launch party`)
  await expect(find).toContainText('1 of 2')
  await page.getByRole('button', { name: 'Editor only' }).click()
})

test('the search shortcut puts the focus in the search field', async ({ page }) => {
  await page.getByTestId('note-list').click()
  await page.keyboard.press('ControlOrMeta+Shift+f')
  await expect(searchField(page)).toBeFocused()
})

async function createNotebook(page: Page, name: string, parent?: string): Promise<void> {
  const sidebar = page.getByRole('navigation', { name: 'Sidebar' })
  if (parent) {
    await sidebar.getByRole('button', { name: `Actions for ${parent}` }).click()
    await page.getByRole('menuitem', { name: 'New subnotebook' }).click()
  } else {
    await sidebar.getByRole('button', { name: 'New notebook' }).click()
  }
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

test('a path in book: tells apart two notebooks of the same name, also after a reload', async ({ page }) => {
  const word = uniqueWord()
  await createNotebook(page, `${word} work`)
  await createNotebook(page, `${word} projects`, `${word} work`)
  // A new notebook opens at once: the note goes there.
  await createNote(page, `${word} office`, 'Desk')
  await createNotebook(page, `${word} home`)
  await createNotebook(page, `${word} projects`, `${word} home`)
  await createNote(page, `${word} garden`, 'Shed')
  const items = page.getByTestId('note-item')

  await searchField(page).fill(`book:"${word} projects"`)
  await expect(items).toHaveCount(2)

  await searchField(page).fill(`book:"${word} work/${word} projects"`)
  await expect(items).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} office`)

  await page.reload()
  await searchField(page).fill(`book:"${word} home / ${word} projects"`)
  await expect(items).toHaveCount(1)
  await expect(noteList(page)).toContainText(`${word} garden`)
})

test('sorts a search by relevance when asked, the usual order comes back after it and a reload', async ({
  page,
}) => {
  const word = uniqueWord()
  await createNote(page, `${word} guide`, 'The best match, by its title')
  await createNote(page, 'Travel notes', `A long page that names ${word} once among many other words`)
  const first = noteList(page).getByTestId('note-item').first()
  const sort = page.getByTestId('note-sort').getByRole('button')

  await sort.click()
  await expect(page.getByRole('menuitemradio', { name: 'Relevance' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await searchField(page).fill(word)
  await expect(page.getByTestId('note-item')).toHaveCount(2)
  await expect(first).toContainText('Travel notes')
  await sort.click()
  await page.getByRole('menuitemradio', { name: 'Relevance' }).click()
  await expect(sort).toHaveText('Sort by Relevance')
  await expect(first).toContainText(`${word} guide`)

  await searchField(page).fill('')
  await expect(sort).toHaveText('Sort by Date modified')
  await expect(first).toContainText('Travel notes')

  await page.reload()
  await searchField(page).fill(word)
  await expect(page.getByTestId('note-item')).toHaveCount(2)
  await expect(sort).toHaveText('Sort by Date modified')
  await expect(first).toContainText('Travel notes')
})
