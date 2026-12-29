import { expect, test, type Browser, type Page } from '@playwright/test'
import { accountButton, signIn, signOut, signUp } from './session'
import { expectPushed, pendingChanges } from './synced'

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
  // The live updates subscription renews the session cookie: a test that drops the
  // cookie must not race its response, or the session comes back.
  const subscribed = page.waitForResponse((response) => response.url().includes('/__transmit/subscribe'))
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  await subscribed
  return page
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
  await page.keyboard.insertText(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

/** Replaces the whole body of the open note. */
async function replaceBody(page: Page, body: string): Promise<void> {
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(body)
  await expect(content(page)).toHaveText(body)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function noteAction(page: Page, name: string): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name }).click()
}

test('the sidebar shows the last sync whole, in English and in French', async ({ page }) => {
  // An account of its own: the language is kept on the account.
  const email = await signUp(page, 'sync-line')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  const detail = page.getByTestId('sync-state').locator('xpath=following-sibling::span')
  const cutBy = () => detail.evaluate((element) => element.scrollWidth - element.clientWidth)

  await expect(detail).toContainText(/\d{1,2}:\d{2}/)
  expect(await cutBy()).toBe(0)

  await accountButton(page, email).click()
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await expect(syncState(page)).toHaveText('Synchronisé', syncTimeout)
  await expect(detail).toContainText(/\d{1,2}:\d{2}/)
  expect(await cutBy()).toBe(0)
})

test('shows pending changes, then synced, and the edit survives a reload and reaches another device', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)

  await createNote(page, 'Synced note', 'Written here')

  await expect(syncState(page)).toHaveText(/pending change/)
  await expectPushed(page)
  await expect(page.getByTestId('sync-indicator')).toContainText('Last sync:')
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
  // A title of its own: a retry or an earlier run leaves its notes on the account.
  const title = `Shared plan ${Date.now()}`
  const conflictCopy = new RegExp(`^${title} \\(conflict on `)
  const first = await openSignedIn(browser)
  await createNote(first, title, 'line')
  await expectPushed(first)
  const second = await openSignedIn(browser)
  await noteList(second).getByRole('button', { name: title }).click()
  await expect(content(second)).toHaveText('line')

  await first.context().setOffline(true)
  await second.context().setOffline(true)
  await expect(syncState(first)).toHaveText('Offline', syncTimeout)
  await replaceBody(first, 'line from the first device')
  await replaceBody(second, 'line from the second device')
  await expect(syncState(second)).toHaveText('Offline')
  await first.context().setOffline(false)
  await expectPushed(first)
  await second.context().setOffline(false)
  await expectPushed(second)

  // The original takes the server version; the local one became a copy.
  await expect(content(second)).toHaveText('line from the first device')
  const conflicts = second.getByRole('button', { name: '1 conflict: show them' })
  await expect(conflicts).toHaveText('1 conflict')
  await conflicts.click()
  await expect(second.getByTestId('list-title')).toHaveText('Conflicts')
  await expect(noteList(second).getByTestId('note-item')).toHaveCount(1)
  await expect(noteList(second).getByTestId('conflict-badge')).toHaveText('Conflict')
  await noteList(second).getByRole('button', { name: conflictCopy }).click()
  await expect(content(second)).toHaveText('line from the second device')
  const banner = second.getByTestId('conflict-banner')
  await expect(banner).toBeVisible()

  await banner.getByRole('button', { name: 'Open the original' }).click()
  await expect(panel(second).getByRole('textbox', { name: 'Title' })).toHaveValue(title)
  await expect(second.getByTestId('conflict-banner')).toBeHidden()
  await second
    .getByRole('navigation', { name: 'Sidebar' })
    .getByRole('button', { name: /^Conflicts/ })
    .click()
  await noteList(second).getByRole('button', { name: conflictCopy }).click()
  await second.getByTestId('conflict-banner').getByRole('button', { name: 'Mark as resolved' }).click()

  await expect(second.getByTestId('conflict-banner')).toBeHidden()
  await expect(second.getByTestId('sync-conflicts')).toBeHidden()
  await expect(second.getByText('No conflicts to resolve.')).toBeVisible()
  await second.reload()
  await expect(syncState(second)).toHaveText('Synced', syncTimeout)
  await expect(second.getByTestId('sync-conflicts')).toBeHidden()
  await expect(noteList(second).getByRole('button', { name: new RegExp(`^${title}`) })).toHaveCount(2)
  await first.context().close()
  await second.context().close()
})

test('revision history shows the diff, restores a revision and undoes the restore', async ({ browser }) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'History note', 'first version')
  await expectPushed(page)
  await replaceBody(page, 'second version')
  await expectPushed(page)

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
  await expectPushed(page)
  await page.reload()
  await noteList(page).getByRole('button', { name: 'History note' }).click()
  await expect(content(page)).toHaveText('first version')
  await page.context().close()
})

test('an expired session asks to sign in again, keeps the change and pushes it after signing in', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  const title = `Written while expired ${Date.now()}`
  // The session cookie disappears: the server no longer knows this tab.
  await page.context().clearCookies()

  await createNote(page, title, 'kept on this device')
  const problem = page.getByTestId('sync-problem')
  await expect(problem).toContainText('Your session has expired', syncTimeout)
  await expect(syncState(page)).toHaveText('Sync error')
  await problem.getByRole('button', { name: 'Sign in again' }).click()
  await expect(page).toHaveURL(/\/login/)
  await signIn(page, email)
  // Synced: the outbox, change included, reached the server.
  await expectPushed(page)
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(content(page)).toHaveText('kept on this device')
  await page.context().close()
})

test("another account's session stops the sync, keeps the changes and gets none of them", async ({
  browser,
}) => {
  const otherEmail = await signUpInNewContext(browser)
  const page = await openSignedIn(browser)
  const title = `Written under another session ${Date.now()}`
  const other = await browser.newPage()
  await signIn(other, otherEmail, { goto: true })
  await expectPushed(other)
  // The cookies change behind the app's back: the UI refuses a sign-in over an open session.
  await page.context().addCookies(await other.context().cookies())

  const refused = page.waitForResponse(
    (response) => response.url().includes('/api/sync/') && response.status() === 409
  )
  await createNote(page, title, 'kept on this device')
  expect(await (await refused).json()).toMatchObject({ code: 'E_SESSION_USER_MISMATCH' })
  const problem = page.getByTestId('sync-problem')
  await expect(problem).toContainText('Another account signed in in this browser', syncTimeout)
  await expect(syncState(page)).toHaveText('Sync error')

  // Stopped: a new write, which syncs 2 s later otherwise, sends nothing more.
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/sync/')) requests.push(request.url())
  })
  await replaceBody(page, 'changed after the stop')
  await page.waitForTimeout(4_000)
  expect(requests).toEqual([])
  expect(await pendingChanges(page)).toBeGreaterThan(0)

  // Nothing reached the account whose session it was.
  await other.reload()
  await expectPushed(other)
  await expect(noteList(other).getByRole('button', { name: title })).toBeHidden()
  await other.context().close()

  // That session over, signing in again sends what was kept.
  await problem.getByRole('button', { name: 'Sign in again' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.context().clearCookies()
  // The reload brings the CSRF cookie of the new anonymous session.
  await page.reload()
  await signIn(page, email)
  await expectPushed(page)
  const device = await openSignedIn(browser)
  await noteList(device).getByRole('button', { name: title }).click()
  await expect(content(device)).toHaveText('changed after the stop')
  await device.context().close()
  await page.context().close()
})

test('signing in as another account in a second tab stops the first one, without losing its changes', async ({
  browser,
}) => {
  const otherEmail = await signUpInNewContext(browser)
  const first = await openSignedIn(browser)
  const title = `Pending across tabs ${Date.now()}`
  // Pushes fail in both tabs: the change stays in the outbox.
  const refusePush = (page: Page) => page.route('**/api/sync/push', (route) => route.abort())
  await refusePush(first)
  await createNote(first, title, 'not pushed yet')
  await expect(syncState(first)).toHaveText('Offline', syncTimeout)

  const second = await first.context().newPage()
  await refusePush(second)
  await second.goto('/')
  await expect(accountButton(second, email)).toBeVisible()
  await signOut(second)
  await expect(first).toHaveURL(/\/login/)
  await signIn(second, otherEmail)
  await expect(noteList(second).getByRole('button', { name: title })).toBeHidden()
  await expect(first).toHaveURL(/\/login/)

  // Back to the first account (signing in is refused while another one is).
  await signOut(second)
  await first.unrouteAll()
  await signIn(first, email)
  // Synced: the change kept in the outbox reached the server.
  await expectPushed(first)
  await first.reload()
  await noteList(first).getByRole('button', { name: title }).click()
  await expect(content(first)).toHaveText('not pushed yet')
  await first.context().close()
})

test('waiting for the push waits for the answer of the server, not for the "Synced" left by the last sync', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  let answered = false
  await page.route('**/api/sync/push', async (route) => {
    const response = await route.fetch()
    // A slow server: the answer comes well after the note is on screen.
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    answered = true
    await route.fulfill({ response })
  })

  await createNote(page, `Slow push ${Date.now()}`, 'sent later')
  await expectPushed(page)

  expect(answered).toBe(true)
  await page.context().close()
})

async function signUpInNewContext(browser: Browser): Promise<string> {
  const context = await browser.newContext()
  const address = await signUp(await context.newPage(), 'sync-other')
  await context.close()
  return address
}

test('a device whose browser reports offline while the server answers keeps the account default notebook', async ({
  browser,
}) => {
  // navigator.onLine can be false while the server answers (a network change on the
  // host, issue #185): the device must not create its own Inbox before its first pull.
  const context = await browser.newContext()
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false })
  })
  const page = await context.newPage()
  const inbox = page.getByRole('tree', { name: 'Notebooks' }).getByRole('treeitem', { name: /^Inbox\b/ })
  const pulled = page.waitForResponse(
    (response) => response.url().includes('/api/sync/pull') && response.ok()
  )
  await signIn(page, email, { goto: true })
  await pulled
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  // After a reload the tree shows every notebook stored on the device at once.
  await page.reload()

  await expect(inbox).toHaveCount(1)
  await expect(inbox).toHaveAccessibleName(/Default notebook/)
  await context.close()
})
