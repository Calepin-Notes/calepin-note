import { expect, test, type Browser, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'sync')
  await page.close()
})

/** A cycle runs 2 s after a write; leave room for slow machines. */
const syncTimeout = { timeout: 20_000 }

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const noteList = (page: Page) => page.getByTestId('note-list')
const syncState = (page: Page) => page.getByTestId('sync-state')

async function openSignedIn(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  return page
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
  await page.keyboard.insertText(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
}

/** Replaces the whole body of the open note. */
async function replaceBody(page: Page, body: string): Promise<void> {
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(body)
  await expect(content(page)).toHaveText(body)
}

async function noteAction(page: Page, name: string): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name }).click()
}

test('shows pending changes, then synced, and the edit survives a reload and reaches another device', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)

  await createNote(page, 'Synced note', 'Written here')

  await expect(syncState(page)).toHaveText(/pending change/)
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  await expect(page.getByTestId('sync-indicator')).toContainText('Last synced:')
  await page.reload()
  await noteList(page).getByRole('button', { name: 'Synced note' }).click()
  await expect(content(page)).toHaveText('Written here')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  const other = await openSignedIn(browser)
  await noteList(other).getByRole('button', { name: 'Synced note' }).click()
  await expect(content(other)).toHaveText('Written here')
  await page.context().close()
  await other.context().close()
})

test('two devices editing the same line offline end with one conflict copy to resolve', async ({
  browser,
}) => {
  const first = await openSignedIn(browser)
  await createNote(first, 'Shared plan', 'line')
  await expect(syncState(first)).toHaveText('Synced', syncTimeout)
  const second = await openSignedIn(browser)
  await noteList(second).getByRole('button', { name: 'Shared plan' }).click()
  await expect(content(second)).toHaveText('line')

  await first.context().setOffline(true)
  await second.context().setOffline(true)
  await expect(syncState(first)).toHaveText('Offline', syncTimeout)
  await replaceBody(first, 'line from the first device')
  await replaceBody(second, 'line from the second device')
  await expect(syncState(second)).toHaveText('Offline')
  await first.context().setOffline(false)
  await expect(syncState(first)).toHaveText('Synced', syncTimeout)
  await second.context().setOffline(false)
  await expect(syncState(second)).toHaveText('Synced', syncTimeout)

  // The original takes the server version; the local one became a copy.
  await expect(content(second)).toHaveText('line from the first device')
  const conflicts = second.getByRole('button', { name: 'Show unresolved conflicts (1)' })
  await expect(conflicts).toHaveText('1 conflict')
  await conflicts.click()
  await expect(second.getByTestId('list-title')).toHaveText('Conflicts')
  await expect(noteList(second).getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(second).getByTestId('conflict-badge')).toHaveText('Conflict')
  await noteList(second)
    .getByRole('button', { name: /^Shared plan \(conflict on / })
    .click()
  await expect(content(second)).toHaveText('line from the second device')
  const banner = second.getByTestId('conflict-banner')
  await expect(banner).toBeVisible()

  await banner.getByRole('button', { name: 'Open the original' }).click()
  await expect(panel(second).getByRole('textbox', { name: 'Title' })).toHaveValue('Shared plan')
  await expect(second.getByTestId('conflict-banner')).toBeHidden()
  await second
    .getByRole('navigation', { name: 'Sidebar' })
    .getByRole('button', { name: /^Conflicts/ })
    .click()
  await noteList(second)
    .getByRole('button', { name: /^Shared plan \(conflict on / })
    .click()
  await second.getByTestId('conflict-banner').getByRole('button', { name: 'Mark as resolved' }).click()

  await expect(second.getByTestId('conflict-banner')).toBeHidden()
  await expect(second.getByTestId('sync-conflicts')).toBeHidden()
  await expect(second.getByText('No conflicts to resolve.')).toBeVisible()
  await second.reload()
  await expect(syncState(second)).toHaveText('Synced', syncTimeout)
  await expect(second.getByTestId('sync-conflicts')).toBeHidden()
  await expect(noteList(second).getByRole('button', { name: /^Shared plan/ })).toHaveCount(2)
  await first.context().close()
  await second.context().close()
})

test('revision history shows the diff, restores a revision and undoes the restore', async ({ browser }) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'History note', 'first version')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  await replaceBody(page, 'second version')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  await noteAction(page, 'Revision history')
  const dialog = page.getByRole('dialog', { name: 'Revision history' })
  await expect(dialog.getByTestId('revision-list').getByRole('button').first()).toBeVisible()
  await expect(dialog.locator('[data-kind="removed"]')).toContainText('first version')
  await expect(dialog.locator('[data-kind="added"]')).toContainText('second version')
  await expect(dialog.getByTestId('revision-list')).toContainText('by you')

  await dialog.getByRole('button', { name: 'Restore this revision' }).click()
  await expect(dialog.getByTestId('history-notice')).toHaveText('Revision restored.', syncTimeout)
  await expect(content(page)).toHaveText('first version')
  await dialog.getByRole('button', { name: 'Undo the restore' }).click()
  await expect(dialog.getByTestId('history-notice')).toHaveText('Restore undone.', syncTimeout)
  await expect(content(page)).toHaveText('second version')

  // The first revision stays selected: restore it again, then check it persists.
  await dialog.getByRole('button', { name: 'Restore this revision' }).click()
  await expect(dialog.getByTestId('history-notice')).toHaveText('Revision restored.', syncTimeout)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(content(page)).toHaveText('first version')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  await page.reload()
  await noteList(page).getByRole('button', { name: 'History note' }).click()
  await expect(content(page)).toHaveText('first version')
  await page.context().close()
})
