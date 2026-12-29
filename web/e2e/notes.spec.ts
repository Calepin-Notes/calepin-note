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

/**
 * Accessible name of a sidebar entry: "<name> [Default notebook] <n notes>"
 * (the visible count is hidden from assistive tech, which hears "3 notes").
 */
function entryName(name: string, count = '(No notes|\\d+ notes?)'): RegExp {
  return new RegExp(`^${name}\\s*(Default notebook\\s*)?${count}$`)
}

function notebookEntry(page: Page, name: string, count?: string) {
  return page.getByTestId('notebook-tree').getByRole('button', { name: entryName(name, count) })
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
    .getByRole('button', { name: entryName('home') })
    .click()
  await expect(noteList(page).getByRole('button', { name: 'Groceries' })).toBeVisible()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')

  await page.reload()
  await sidebar(page).getByRole('button', { name: 'All notes' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await noteList(page).getByRole('button', { name: 'Groceries' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Content' })).toHaveText('# List- bread')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#home')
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
  await page.getByRole('button', { name: 'Sort by Date modified' }).click()
  await page.getByRole('menuitemradio', { name: 'Title' }).click()
  await expect(page.getByTestId('note-item').first()).toContainText('Alpha')
  await noteList(page).getByRole('button', { name: 'Beta' }).click()
  await noteAction(page, 'Pin to the top')
  await expect(page.getByTestId('note-item').first()).toContainText('Beta')

  await noteList(page).getByRole('button', { name: 'Beta' }).focus()
  await page.keyboard.press('ControlOrMeta+d')
  await expect(noteList(page).getByRole('button', { name: 'Beta (copy)' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Sort by Title' })).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: 'Alpha' })).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: /^Beta( \(copy\))?( Pinned)?$/ })).toHaveCount(2)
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

  // The trash is the account's: other tests may have left notes in it.
  await sidebar(page).getByRole('button', { name: 'Trash' }).click()
  await expect(noteList(page).getByRole('button', { name: 'Old idea' })).toBeVisible()
  await noteList(page).getByRole('button', { name: 'Draft' }).click()
  await noteAction(page, 'Restore')
  await expect(noteList(page).getByRole('button', { name: 'Draft' })).toBeHidden()
  await expect(noteList(page).getByRole('button', { name: 'Old idea' })).toBeVisible()

  await page.getByRole('button', { name: 'Empty trash' }).click()
  await page
    .getByRole('dialog', { name: 'Empty the trash?' })
    .getByRole('button', { name: 'Delete forever' })
    .click()
  await expect(page.getByText('The trash is empty.')).toBeVisible()

  await page.reload()
  await expect(sidebar(page).getByRole('button', { name: entryName('Trash', 'No notes') })).toBeVisible()
  await notebookEntry(page, 'Scratch').click()
  await expect(noteList(page).getByRole('button', { name: 'Draft' })).toBeVisible()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')
})

test('bulk restore and bulk delete forever in the trash', async ({ page }) => {
  // A fresh notebook: "select all" holds only this test's notes.
  await createNotebook(page, 'Bin')
  await expect(page.getByTestId('list-title')).toHaveText('Bin')
  await createNote(page, 'Keep me')
  await createNote(page, 'Lose me')
  await createNote(page, 'Also lose')
  await page.getByRole('checkbox', { name: 'Select all notes' }).check()
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Move to trash' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('No notes')

  await sidebar(page).getByRole('button', { name: 'Trash' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('3 notes')
  await noteList(page).getByRole('checkbox', { name: 'Select Keep me' }).check()
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')

  await page.getByRole('checkbox', { name: 'Select all notes' }).check()
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Delete forever' }).click()
  await page
    .getByRole('dialog', { name: 'Delete forever?' })
    .getByRole('button', { name: 'Delete forever' })
    .click()
  await expect(page.getByText('The trash is empty.')).toBeVisible()

  await page.reload()
  await expect(sidebar(page).getByRole('button', { name: entryName('Trash', 'No notes') })).toBeVisible()
  await sidebar(page).getByRole('button', { name: 'Trash' }).click()
  await expect(page.getByText('The trash is empty.')).toBeVisible()
  await notebookEntry(page, 'Bin').click()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')
  await expect(noteList(page).getByRole('button', { name: 'Keep me' })).toBeVisible()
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
  // Regression: the tag field used to push the "Add" button under the note panel.
  const column = await page.getByTestId('list-column').boundingBox()
  const addButton = await bulk.getByRole('button', { name: 'Add' }).boundingBox()
  if (!column || !addButton) throw new Error('list column or Add button is not rendered')
  expect(addButton.x + addButton.width).toBeLessThanOrEqual(column.x + column.width)
  await bulk.getByLabel('Set status').selectOption({ label: 'On hold' })
  await bulk.getByLabel('Add a tag').fill('batch')
  await bulk.getByRole('button', { name: 'Add' }).click()
  // The notebook menu filters by fuzzy search (SPEC §8.5).
  await bulk.locator('button[aria-haspopup="listbox"]').click()
  await bulk.getByRole('combobox', { name: 'Filter Move to' }).fill('archv')
  await bulk.getByRole('option', { name: 'Archive', exact: true }).click()

  await notebookEntry(page, 'Archive').click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await expect(page.getByTestId('note-item').first()).toContainText('#batch')
  await expect(page.getByTestId('note-item').first()).toContainText('On hold')

  await page.reload()
  await notebookEntry(page, 'Archive').click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await expect(page.getByTestId('note-item').first()).toContainText('#batch')
  await expect(page.getByTestId('note-item').first()).toContainText('On hold')

  await page.getByRole('checkbox', { name: 'Select all notes' }).check()
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Move to trash' }).click()
  await expect(page.getByTestId('list-count')).toHaveText('No notes')
  await page.reload()
  await notebookEntry(page, 'Archive').click()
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
  // The nesting made by drag and drop survived the reload.
  await sidebar(page).getByRole('button', { name: 'Expand Office' }).click()
  await expect(notebookEntry(page, 'Hobbies')).toBeVisible()
})

test('drag selected notes onto a notebook', async ({ page }) => {
  // Names unused by earlier tests: their notebooks and notes sync here too.
  await createNotebook(page, 'Shelf')
  await createNotebook(page, 'Desk')
  await expect(page.getByTestId('list-title')).toHaveText('Desk')
  await createNote(page, 'First')
  await createNote(page, 'Second')
  await createNote(page, 'Stays')

  await noteList(page).getByRole('checkbox', { name: 'Select First' }).check()
  await noteList(page).getByRole('checkbox', { name: 'Select Second' }).check()
  await page.getByTestId('note-item').filter({ hasText: 'First' }).dragTo(notebookEntry(page, 'Shelf'))
  await expect(notebookEntry(page, 'Shelf', '2 notes')).toBeVisible()

  await page.reload()
  await notebookEntry(page, 'Shelf').click()
  await expect(page.getByTestId('list-count')).toHaveText('2 notes')
  await expect(noteList(page).getByRole('button', { name: 'First' })).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: 'Second' })).toBeVisible()
  await notebookEntry(page, 'Desk').click()
  await expect(page.getByTestId('list-count')).toHaveText('1 note')
  await expect(noteList(page).getByRole('button', { name: 'Stays' })).toBeVisible()
})

async function notebookAction(page: Page, notebook: string, action: string): Promise<void> {
  await sidebar(page)
    .getByRole('button', { name: `Actions for ${notebook}` })
    .click()
  await page.getByRole('menuitem', { name: action }).click()
}

test('rename, set as default and delete notebooks', async ({ page }) => {
  // Deleting the Inbox would reach the next tests through sync: own account.
  await signOut(page)
  await signUp(page, 'notebooks')
  await createNotebook(page, 'Work')
  await createNotebook(page, 'Old')

  await notebookAction(page, 'Old', 'Edit')
  const editDialog = page.getByRole('dialog', { name: 'Edit notebook' })
  await editDialog.getByLabel('Name').fill('Archive')
  await editDialog.getByRole('button', { name: 'Save' }).click()
  await expect(notebookEntry(page, 'Archive')).toBeVisible()

  await notebookAction(page, 'Work', 'Set as default')
  await notebookAction(page, 'Inbox', 'Delete')
  await page
    .getByRole('dialog', { name: 'Delete this notebook?' })
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(notebookEntry(page, 'Inbox')).toBeHidden()

  await page.reload()
  await expect(notebookEntry(page, 'Archive')).toBeVisible()
  await expect(notebookEntry(page, 'Inbox')).toBeHidden()
  await sidebar(page).getByRole('button', { name: 'Actions for Work' }).click()
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeHidden()
})

test('change the color of a tag, kept after a reload', async ({ page }) => {
  await createNote(page, 'Colored')
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('palette')
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')
  const chip = panel(page).getByTestId('note-tags').getByText('#palette')
  const dialog = page.getByRole('dialog', { name: 'Edit tag' })
  const openDialog = async () => {
    await sidebar(page).getByRole('button', { name: 'Actions for tag palette' }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
  }

  // The first color is drawn at random: going through two of them always changes it.
  for (const [label, token] of [
    ['Rose', 'rose'],
    ['Lavender', 'lavender'],
  ] as const) {
    await openDialog()
    await dialog.getByText(label, { exact: true }).click()
    await expect(dialog.getByRole('radio', { name: label })).toBeChecked()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(chip).toHaveClass(new RegExp(`bg-${token}`))
  }

  await page.reload()
  await noteList(page).getByRole('button', { name: 'Colored' }).click()
  await expect(chip).toHaveClass(/bg-lavender/)
  await openDialog()
  await expect(dialog.getByRole('radio', { name: 'Lavender' })).toBeChecked()
})

test('rename and delete a tag', async ({ page }) => {
  await createNote(page, 'Tagged')
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('draft')
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')

  await sidebar(page).getByRole('button', { name: 'Actions for tag draft' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit tag' })
  await dialog.getByLabel('Name').fill('final')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(panel(page).getByTestId('note-tags')).toContainText('#final')

  await page.reload()
  await noteList(page).getByRole('button', { name: 'Tagged' }).click()
  await expect(panel(page).getByTestId('note-tags')).toContainText('#final')
  await sidebar(page).getByRole('button', { name: 'Actions for tag final' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await dialog.getByRole('button', { name: 'Delete tag' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  // Earlier tests' tags sync here too: only this one must be gone.
  const finalTag = sidebar(page).getByRole('button', { name: 'Actions for tag final' })
  await expect(finalTag).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
  await expect(finalTag).toBeHidden()
  await noteList(page).getByRole('button', { name: 'Tagged' }).click()
  await expect(panel(page).getByTestId('note-tags')).toBeHidden()
})

test('remove a tag from a note with its chip', async ({ page }) => {
  await createNote(page, 'Chip')
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('temp')
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#temp')

  await panel(page).getByRole('button', { name: 'Remove tag temp' }).click()
  await expect(panel(page).getByTestId('note-tags')).toBeHidden()
  await expect(noteList(page).getByTestId('note-item').filter({ hasText: 'Chip' })).not.toContainText('#temp')

  await page.reload()
  await noteList(page).getByRole('button', { name: 'Chip' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Chip')
  await expect(panel(page).getByTestId('note-tags')).toBeHidden()
  await expect(sidebar(page).getByRole('button', { name: entryName('temp', 'No notes') })).toBeVisible()
})

test('collapse and resize the columns, kept after a reload', async ({ page }) => {
  const resizer = page.getByRole('separator', { name: 'Resize note list' })
  const width = Number(await resizer.getAttribute('aria-valuenow'))
  await resizer.focus()
  await resizer.press('ArrowRight')
  await expect(resizer).not.toHaveAttribute('aria-valuenow', String(width))
  const resized = await resizer.getAttribute('aria-valuenow')

  await page.getByRole('button', { name: 'Hide sidebar' }).click()
  await expect(sidebar(page)).toBeHidden()

  await page.reload()
  await expect(sidebar(page)).toBeHidden()
  await expect(page.getByRole('separator', { name: 'Resize note list' })).toHaveAttribute(
    'aria-valuenow',
    resized ?? ''
  )
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await expect(sidebar(page)).toBeVisible()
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

test('signs back in after a sign-out made offline', async ({ page }) => {
  const isApi = (url: URL) => url.pathname.startsWith('/api/')
  await page.route(isApi, (route) => route.abort('internetdisconnected'))
  await signOut(page)
  await page.unroute(isApi)

  // The server session is still open: signing in must close it first.
  await signIn(page, email)
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

test('sidebar sections fold and stay folded, search buttons scope the palette, and the sync status sits in the sidebar', async ({
  page,
}) => {
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await expect(sidebar(page).getByTestId('sync-indicator')).toBeVisible()
  await expect(page.getByTestId('sync-indicator')).toHaveCount(1)
  await expect(sidebar(page).getByTestId('agent-count')).toHaveText('No agent connected')
  await expect(sidebar(page).getByTestId('agent-no-activity')).toBeVisible()

  await sidebar(page).getByRole('button', { name: 'Search notebooks' }).click()
  await expect(palette.getByRole('combobox')).toHaveValue('/')
  await expect(palette.getByRole('option', { name: /Inbox/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await sidebar(page).getByRole('button', { name: 'Search tags' }).click()
  await expect(palette.getByRole('combobox')).toHaveValue('#')
  await page.keyboard.press('Escape')

  await sidebar(page).getByRole('button', { name: 'Status', exact: true }).click()
  await expect(sidebar(page).getByRole('button', { name: 'On hold' })).toBeHidden()

  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(sidebar(page).getByRole('button', { name: 'Status', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false'
  )
  await expect(sidebar(page).getByRole('button', { name: 'On hold' })).toBeHidden()
  await sidebar(page).getByRole('button', { name: 'Status', exact: true }).click()
  await expect(sidebar(page).getByRole('button', { name: 'On hold' })).toBeVisible()

  await sidebar(page).getByRole('link', { name: 'Templates' }).click()
  await expect(page).toHaveURL(/\/settings\/notes#templates$/)
  await expect(page.getByTestId('templates-settings')).toBeInViewport()
  await expect(page.getByTestId('sync-indicator')).toHaveCount(1)
})
