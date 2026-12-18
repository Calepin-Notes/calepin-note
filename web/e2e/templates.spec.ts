import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'templates')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const noteList = (page: Page) => page.getByTestId('note-list')
const settings = (page: Page) => page.getByTestId('templates-settings')

const templateBody = [
  '---',
  'title: "Meeting {{date:YYYY-MM-DD}}"',
  'tags: [meeting]',
  'status: active',
  '---',
  '<!-- agent: list the attendees and the decisions -->',
  '# {{title}}',
  '',
  'Attendees',
].join('\n')

/** Today as `YYYY-MM-DD` in the browser's time zone (the one the app uses). */
function browserToday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const now = new Date()
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  })
}

async function createTemplate(page: Page, name: string, body: string): Promise<void> {
  await openSettingsTab(page, 'Notes')
  await settings(page).getByRole('button', { name: 'New template' }).click()
  const dialog = page.getByRole('dialog', { name: 'New template' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('textbox', { name: 'Content' }).fill(body)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(settings(page).getByTestId('template-row')).toContainText([name])
}

async function expectNoteFromTemplate(page: Page, title: string): Promise<void> {
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(title)
  await expect(panel(page).getByLabel('Status')).toHaveValue('active')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#meeting')
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await expect(content).toContainText(`# ${title}`)
  await expect(content).toContainText('Attendees')
  await expect(content).not.toContainText('agent')
  await expect(content).not.toContainText('status: active')
}

test('fills an empty note from a template and keeps it after a reload', async ({ page }) => {
  await createTemplate(page, 'Meeting notes', templateBody)
  await page.getByRole('link', { name: 'Back to notes' }).click()
  const title = `Meeting ${await browserToday(page)}`

  // With a template, "New note" opens the picker on the blank note: Enter creates it.
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Choose a template' })
  await expect(picker.getByRole('option', { name: 'Blank note' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await panel(page).getByRole('button', { name: 'Use a template' }).click()
  await picker.getByLabel('Search templates').fill('meet')
  // The gallery has a "Meeting notes" too: the user's template comes first, under its own heading.
  await expect(
    picker.getByRole('group', { name: 'My templates' }).getByRole('option', { name: 'Meeting notes' })
  ).toHaveAttribute('aria-selected', 'true')
  await expect(picker.getByTestId('template-preview').getByRole('heading', { name: title })).toHaveCount(2)
  await picker.getByRole('button', { name: 'Use this template' }).click()

  await expect(picker).toBeHidden()
  await expectNoteFromTemplate(page, title)
  await expect(panel(page).getByRole('button', { name: 'Use a template' })).toBeHidden()
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expectNoteFromTemplate(page, title)
  await openSettingsTab(page, 'Notes')
  await expect(settings(page).getByTestId('template-row')).toContainText(['Meeting notes'])
})

test('creates a note from a template with the keyboard shortcut', async ({ page }) => {
  await createTemplate(page, 'Shortcut meeting', templateBody)
  await page.getByRole('link', { name: 'Back to notes' }).click()
  const title = `Meeting ${await browserToday(page)}`

  // Ctrl/Cmd+T belongs to the browser tab; the second default binding reaches the app.
  await page.keyboard.press('ControlOrMeta+Alt+t')
  const picker = page.getByRole('dialog', { name: 'Choose a template' })
  await picker.getByLabel('Search templates').fill('shortcut')
  await picker.getByRole('button', { name: 'Use this template' }).click()

  await expect(picker).toBeHidden()
  await expectNoteFromTemplate(page, title)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await expect(noteList(page).getByRole('button', { name: title }).first()).toBeVisible()
})

test('creates the missing notebook a template names and keeps it after a reload', async ({ page }) => {
  const body = ['---', 'title: Weekly review', 'notebook: [Projects, Reviews]', '---', 'Done this week'].join(
    '\n'
  )
  await createTemplate(page, 'Weekly review', body)
  await page.getByRole('link', { name: 'Back to notes' }).click()

  await page.keyboard.press('ControlOrMeta+Alt+t')
  const picker = page.getByRole('dialog', { name: 'Choose a template' })
  await picker.getByLabel('Search templates').fill('weekly')
  await picker.getByRole('button', { name: 'Use this template' }).click()

  await expect(picker).toBeHidden()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Weekly review')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  const tree = page.getByTestId('notebook-tree')
  await expect(tree.getByText('Projects')).toBeVisible()
  await page.reload()
  await tree.getByRole('button', { name: 'Expand Projects' }).click()
  await tree.getByText('Reviews').click()
  await expect(noteList(page).getByRole('button', { name: 'Weekly review' })).toBeVisible()
})

test('New note offers the templates: the chosen one makes the note, kept after a reload', async ({
  page,
}) => {
  await createTemplate(page, 'Button meeting', templateBody)
  await page.getByRole('link', { name: 'Back to notes' }).click()
  const title = `Meeting ${await browserToday(page)}`
  const before = await noteList(page).getByTestId('note-item').count()

  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Choose a template' })
  await expect(picker.getByRole('button', { name: 'Create a blank note' })).toBeVisible()
  await picker.getByRole('option', { name: 'Button meeting' }).click()
  await picker.getByRole('button', { name: 'Use this template' }).click()

  await expect(picker).toBeHidden()
  await expectNoteFromTemplate(page, title)
  await expect(noteList(page).getByTestId('note-item')).toHaveCount(before + 1)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.reload()
  await expect(noteList(page).getByTestId('note-item')).toHaveCount(before + 1)
  await noteList(page).getByRole('button', { name: title }).first().click()
  await expectNoteFromTemplate(page, title)
})
