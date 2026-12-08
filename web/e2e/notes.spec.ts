import { expect, test, type Page } from '@playwright/test'
import { signIn, signOut, signUp } from './session'

let email: string

/**
 * One account for the file (registration is rate limited). Every test runs
 * in a new browser context, but sync pulls the notes earlier tests left on
 * the server: assertions never count notes outside what the test created.
 */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'notes')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  // The first pull is done: what earlier tests left is already in the lists.
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
})

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const noteList = (page: Page) => page.getByTestId('note-list')
const panel = (page: Page) => page.getByTestId('note-panel')

async function createNote(page: Page, title: string, body = ''): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const titleField = panel(page).getByRole('textbox', { name: 'Title' })
  await expect(titleField).toBeFocused()
  await titleField.fill(title)
  if (body) await panel(page).getByRole('textbox', { name: 'Content' }).fill(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
}

/** Runs an entry of the open note's actions menu. */
async function noteAction(page: Page, name: string): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name }).click()
}

async function createNotebook(page: Page, name: string, parent?: string): Promise<void> {
  if (parent) {
    await sidebar(page)
      .getByRole('button', { name: `Actions for ${parent}` })
      .click()
    await page.getByRole('menuitem', { name: 'New subnotebook' }).click()
  } else {
    await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  }
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('radio', { name: 'Briefcase' }).check()
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

/** Notebook button: its accessible name is "<name> <note count>". */
function notebookEntry(page: Page, name: string) {
  return page.getByTestId('notebook-tree').getByRole('button', { name: new RegExp(`^${name} \\d+$`) })
}

test('organize notes in nested notebooks, with tags, and keep them after a reload', async ({ page }) => {
  await createNote(page, 'Groceries', '# List\n- bread')
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('home')
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#home')

  await createNotebook(page, 'Work')
  await createNotebook(page, 'Projects', 'Work')
  await expect(page.getByTestId('list-title')).toHaveText('Projects')
  await createNote(page, 'Roadmap')

  await notebookEntry(page, 'Work').click()
  await expect(noteList(page).getByRole('button', { name: 'Roadmap' })).toBeVisible()
  await sidebar(page).getByRole('button', { name: 'All notes' }).click()
  await noteList(page).getByRole('button', { name: 'Show notebook Work / Projects' }).click()
  await expect(page.getByTestId('list-title')).toHaveText('Projects')
  await notebookEntry(page, 'Work').click()
  await sidebar(page).getByRole('button', { name: 'Expand Work' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('No notes')

  await sidebar(page)
    .getByRole('button', { name: /^home \d+$/ })
    .click()
  await expect(noteList(page).getByRole('button', { name: 'Groceries' })).toBeVisible()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')

  await page.reload()
  await sidebar(page).getByRole('button', { name: 'All notes' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await noteList(page).getByRole('button', { name: 'Groceries' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Content' })).toHaveText('# List- bread')
  await expect(notebookEntry(page, 'Projects')).toBeVisible()
})

test('statuses, pinning, sorting and duplication', async ({ page }) => {
  await createNote(page, 'Beta')
  await createNote(page, 'Alpha')

  await panel(page).getByLabel('Status').selectOption({ label: 'Active' })
  await sidebar(page).getByRole('button', { name: 'Active' }).click()
  await expect(noteList(page).getByRole('button', { name: 'Alpha' })).toBeVisible()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')

  await sidebar(page).getByRole('button', { name: 'All notes' }).click()
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption({ label: 'Title' })
  await expect(page.getByTestId('note-item').first()).toContainText('Alpha')
  await noteList(page).getByRole('button', { name: 'Beta' }).click()
  await noteAction(page, 'Pin to the top')
  await expect(page.getByTestId('note-item').first()).toContainText('Beta')

  await noteList(page).getByRole('button', { name: 'Beta' }).focus()
  await page.keyboard.press('ControlOrMeta+d')
  await expect(noteList(page).getByRole('button', { name: 'Beta (copy)' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('title')
  await expect(noteList(page).getByRole('button', { name: 'Alpha' })).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: /Beta( \(copy\))?$/ })).toHaveCount(2)
})

test('trash, restore and delete forever', async ({ page }) => {
  await createNotebook(page, 'Scratch')
  await expect(page.getByTestId('list-title')).toHaveText('Scratch')
  await createNote(page, 'Old idea')
  await createNote(page, 'Draft')

  await noteAction(page, 'Move to trash')
  await noteList(page).getByRole('button', { name: 'Old idea' }).click()
  await noteAction(page, 'Move to trash')
  await expect(page.getByTestId('list-count')).toHaveText('No notes')

  await sidebar(page).getByRole('button', { name: 'Trash' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await noteList(page).getByRole('button', { name: 'Draft' }).click()
  await noteAction(page, 'Restore')
  await expect(page.getByTestId('list-count')).toHaveText('1 note')

  await page.getByRole('button', { name: 'Empty trash' }).click()
  await page
    .getByRole('dialog', { name: 'Empty the trash?' })
    .getByRole('button', { name: 'Delete forever' })
    .click()
  await expect(page.getByText('The trash is empty.')).toBeVisible()

  await page.reload()
  await notebookEntry(page, 'Scratch').click()
  await expect(noteList(page).getByRole('button', { name: 'Draft' })).toBeVisible()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')
})

test('bulk actions on selected notes', async ({ page }) => {
  await createNotebook(page, 'Archive')
  // A fresh notebook: the selection holds only this test's notes.
  await createNotebook(page, 'Batch')
  await expect(page.getByTestId('list-title')).toHaveText('Batch')
  await createNote(page, 'One')
  await createNote(page, 'Two')

  await page.getByRole('checkbox', { name: 'Select all notes' }).check()
  const bulk = page.getByTestId('bulk-bar')
  await expect(bulk).toContainText('2 selected')
  await bulk.getByLabel('Set status').selectOption({ label: 'On hold' })
  await bulk.getByLabel('Add a tag').fill('batch')
  await bulk.getByRole('button', { name: 'Add' }).click()
  await bulk.getByLabel('Move to').selectOption({ label: 'Archive' })

  await notebookEntry(page, 'Archive').click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await expect(page.getByTestId('note-item').first()).toContainText('#batch')
  await expect(page.getByTestId('note-item').first()).toContainText('On hold')

  await page.getByRole('checkbox', { name: 'Select all notes' }).check()
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Move to trash' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('No notes')
})

test('workspace view and notebook drag and drop', async ({ page }) => {
  // Names unused by earlier tests: their notebooks sync to this device too.
  await createNotebook(page, 'Office')
  await createNote(page, 'Inside office')
  await createNotebook(page, 'Hobbies')

  await notebookEntry(page, 'Hobbies').dragTo(notebookEntry(page, 'Office'))
  await expect(sidebar(page).getByRole('button', { name: 'Expand Office' })).toBeVisible()

  await sidebar(page).getByRole('button', { name: 'Actions for Office' }).click()
  await page.getByRole('menuitem', { name: 'Open as workspace' }).click()
  await expect(page.getByTestId('workspace-banner')).toContainText('Office')
  await expect(notebookEntry(page, 'Inbox')).toBeHidden()
  await sidebar(page).getByRole('button', { name: 'All notes' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')

  await page.reload()
  await expect(page.getByTestId('workspace-banner')).toBeVisible()
  await sidebar(page).getByRole('button', { name: 'Leave workspace' }).click()
  await expect(notebookEntry(page, 'Inbox')).toBeVisible()
})

test('works without the server and keeps or erases local data at sign-out', async ({ page }) => {
  const isApi = (url: URL) => url.pathname.startsWith('/api/')
  await page.route(isApi, (route) => route.abort('internetdisconnected'))
  await page.reload()
  await createNote(page, 'Written offline')
  await page.reload()
  await expect(noteList(page).getByRole('button', { name: 'Written offline' })).toBeVisible()
  await page.unroute(isApi)

  await signOut(page)
  await signIn(page, email)
  await expect(noteList(page).getByRole('button', { name: 'Written offline' })).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })

  const databases = () => page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name))
  const before = await databases()
  await signOut(page, { wipe: true })
  await expect.poll(databases).toHaveLength(before.length - 1)
  // The note was pushed once the server answered again: it comes back from it.
  await signIn(page, email)
  await expect(noteList(page).getByRole('button', { name: 'Written offline' })).toBeVisible({
    timeout: 20_000,
  })
})
