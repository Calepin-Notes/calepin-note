import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { violations } from './axe'
import { brand, codePalettes, themePalettes } from '@calepin/shared/brand'
import { attachmentStatus, expectImageShown, pastePng } from './image'
import { settledColors } from './contrast'
import { signIn, signUp } from './session'
import { cutWords } from './text_lines'

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

/**
 * Sharing a note by public link (SPEC §8.8): the owner creates and revokes
 * the link from the note's menu; a visitor without any session reads the
 * note on `/s/<slug>`.
 */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'share')
  await page.close()
})

/** A cycle runs 2 s after a write; leave room for slow machines. */
const syncTimeout = { timeout: 20_000 }

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const noteList = (page: Page) => page.getByTestId('note-list')
const syncState = (page: Page) => page.getByTestId('sync-state')
const shareDialog = (page: Page) => page.getByRole('dialog', { name: 'Share this note' })
/** The row of a note in the list (the account's other notes may be shared too). */
const noteRow = (page: Page, title: string) =>
  noteList(page).getByTestId('note-item').filter({ hasText: title })
const publicPage = (page: Page) => page.getByTestId('shared-note-page')
const publicBody = (page: Page) => page.getByTestId('shared-note-body')

async function openSignedIn(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  return page
}

/** A visitor: a fresh browser context, without session nor local data. */
async function openAsVisitor(browser: Browser, url: string): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(url)
  return page
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  // The new note is open: typed sooner, the title goes to the previous one.
  const titleField = panel(page).getByRole('textbox', { name: 'Title' })
  await expect(titleField).toBeFocused()
  await titleField.fill(title)
  await content(page).click()
  await page.keyboard.insertText(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function openShareDialog(page: Page): Promise<void> {
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name: 'Share…' }).click()
  await expect(shareDialog(page)).toBeVisible()
}

/** Creates the public link of the open note and returns it. */
async function share(page: Page): Promise<string> {
  await openShareDialog(page)
  await shareDialog(page).getByRole('button', { name: 'Create public link' }).click()
  const link = shareDialog(page).getByTestId('copyable-value')
  await expect(link).toHaveText(/\/s\/[A-Za-z0-9_-]{22}$/)
  return (await link.textContent()) ?? ''
}

test('shares a note by a public link that a visitor without session can read, then revokes it', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'Trip plan', '## Steps\n\n- [ ] pack the bags\n\nSome **important** text.\n')

  const url = await share(page)

  expect(new URL(url).origin).toBe(new URL(page.url()).origin)
  await expect(shareDialog(page).getByRole('link', { name: 'Open' })).toHaveAttribute('target', '_blank')
  expect(await violations(page)).toEqual([])
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(shareDialog(page)).toBeHidden()
  await expect(panel(page).getByTestId('shared-badge')).toBeVisible()
  await expect(noteRow(page, 'Trip plan').getByTestId('shared-badge')).toBeVisible()

  // A visitor, in a browser that never signed in.
  const visitor = await openAsVisitor(browser, url)
  await expect(visitor.getByRole('heading', { level: 1, name: 'Trip plan' })).toBeVisible()
  await expect(publicBody(visitor).getByRole('heading', { level: 2, name: 'Steps' })).toBeVisible()
  await expect(publicBody(visitor).locator('strong')).toHaveText('important')
  await expect(publicBody(visitor).getByRole('checkbox')).toBeDisabled()
  await expect(visitor.getByText(/Last updated on/)).toBeVisible()
  await expect(visitor).toHaveTitle(`Trip plan · ${brand.name}`)
  // Read at 16 px here; the app keeps its own size.
  await expect(publicBody(visitor).locator('p').first()).toHaveCSS('font-size', '16px')
  await expect(
    visitor.getByRole('contentinfo').getByRole('link', { name: `Shared with ${brand.name}` })
  ).toHaveAttribute('href', `https://${brand.domain}/`)
  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
  // No app chrome, no account data.
  await expect(visitor.getByTestId('account-menu')).toHaveCount(0)
  await expect(visitor.getByTestId('note-list')).toHaveCount(0)
  await expect(visitor.getByTestId('sidebar-column')).toHaveCount(0)
  await expect(visitor.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
  expect(await visitor.evaluate(async () => (await indexedDB.databases()).length)).toBe(0)
  expect(await violations(visitor)).toEqual([])

  // The owner reloads without the server answering a pull: the state comes from Dexie.
  await page.route('**/api/sync/pull**', (route) => route.abort())
  await page.reload()
  await noteList(page).getByRole('button', { name: 'Trip plan' }).click()
  await expect(panel(page).getByTestId('shared-badge')).toBeVisible()
  await openShareDialog(page)
  await expect(shareDialog(page).getByTestId('copyable-value')).toHaveText(url)
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()
  await page.unroute('**/api/sync/pull**')

  // An edit reaches the public page once synced.
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText('\nAdded after sharing.\n')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await expect(async () => {
    await visitor.reload()
    await expect(publicBody(visitor)).toContainText('Added after sharing.', { timeout: 2_000 })
  }).toPass(syncTimeout)

  // Revoked: the link stops working for the visitor.
  await openShareDialog(page)
  await shareDialog(page).getByRole('button', { name: 'Revoke link' }).click()
  await expect(shareDialog(page)).toContainText('Revoke this link?')
  await shareDialog(page).getByRole('button', { name: 'Revoke', exact: true }).click()
  await expect(shareDialog(page).getByRole('button', { name: 'Create public link' })).toBeVisible()
  await expect(shareDialog(page).getByTestId('copyable-value')).toHaveCount(0)
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(panel(page).getByTestId('shared-badge')).toHaveCount(0)
  await expect(noteRow(page, 'Trip plan').getByTestId('shared-badge')).toHaveCount(0)

  await visitor.reload()
  await expect(
    visitor.getByRole('heading', { name: 'This link does not exist or is no longer shared' })
  ).toBeVisible()
  await expect(visitor.getByText('Trip plan')).toHaveCount(0)
  expect(await violations(visitor)).toEqual([])

  // Still not shared after a reload of the owner's app.
  await page.reload()
  await noteList(page).getByRole('button', { name: 'Trip plan' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Trip plan')
  await expect(panel(page).getByTestId('shared-badge')).toHaveCount(0)
  await expect(noteRow(page, 'Trip plan').getByTestId('shared-badge')).toHaveCount(0)
  await page.context().close()
  await visitor.context().close()
})

test('the public page of a signed-in owner shows the note only, and a malformed link is not found', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'Read by its owner', 'Public text.')
  const url = await share(page)

  // Same browser, signed in: still no app chrome.
  await page.goto(url)
  await expect(page.getByRole('heading', { level: 1, name: 'Read by its owner' })).toBeVisible()
  await expect(publicBody(page)).toContainText('Public text.')
  await expect(page.getByTestId('account-menu')).toHaveCount(0)
  await expect(page.getByTestId('note-list')).toHaveCount(0)

  await page.goto('/s/not-a-real-link')
  await expect(publicPage(page)).toHaveAttribute('data-state', 'notFound')
  await expect(
    page.getByRole('heading', { name: 'This link does not exist or is no longer shared' })
  ).toBeVisible()

  await page.goto('/s/AAAAAAAAAAAAAAAAAAAAAA')
  await expect(publicPage(page)).toHaveAttribute('data-state', 'notFound')
  await page.context().close()
})

/** Left edge and width of the title, the date and the body of the public page, in whole pixels. */
function columnEdges(visitor: Page): Promise<{ left: number; width: number }[]> {
  return publicPage(visitor)
    .locator('article > *')
    .evaluateAll((parts) =>
      parts.map((part) => {
        const { left, width } = part.getBoundingClientRect()
        return { left: Math.round(left), width: Math.round(width) }
      })
    )
}

const pageWidth = (visitor: Page) => visitor.evaluate(() => document.documentElement.scrollWidth)

test('the public page keeps the title, the date and the body in one column, on a laptop and on a phone', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  const longLine = `const command = "${'word '.repeat(40)}"`
  // Many columns: a cell shrinks to its padding before the table overflows.
  const columns = 20
  const table = [' name |', ' --- |', ' cell |'].map((cell) => `|${cell.repeat(columns)}`).join('\n')
  await createNote(page, 'Wide blocks', `Short text.\n\n\`\`\`js\n${longLine}\n\`\`\`\n\n${table}\n`)
  const wideUrl = await share(page)
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()
  await createNote(page, 'Short note', 'Short text.')
  const shortUrl = await share(page)
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()
  await createNote(page, `https://example.test/${'path'.repeat(20)}`, 'Unbroken title.')
  const longTitleUrl = await share(page)
  await page.context().close()

  // A laptop: the text starts under the title, however short its lines are.
  const visitor = await openAsVisitor(browser, shortUrl)
  await visitor.setViewportSize({ width: 1280, height: 800 })
  await expect(publicBody(visitor)).toContainText('Short text.')
  const [title, ...others] = await columnEdges(visitor)
  expect(others).toEqual([title, title])

  // A phone: the page stays still, the code and the table scroll in place.
  await visitor.setViewportSize({ width: 390, height: 844 })
  await visitor.goto(wideUrl)
  await expect(publicBody(visitor).getByRole('table')).toBeVisible()
  // The highlighted code replaces the plain body when it is ready: measured after that.
  await expect(publicBody(visitor).locator('pre .line > span').first()).toBeVisible()
  expect(await pageWidth(visitor)).toBe(390)
  for (const selector of ['pre', 'table']) {
    const block = publicBody(visitor).locator(selector)
    await block.evaluate((element) => element.scrollTo({ left: 60 }))
    expect(await block.evaluate((element) => element.scrollLeft)).toBe(60)
  }

  // A title without a space is cut into lines.
  await visitor.goto(longTitleUrl)
  await expect(publicBody(visitor)).toContainText('Unbroken title.')
  expect(await pageWidth(visitor)).toBe(390)
  await visitor.context().close()
})

/** The words of the table are whole, and it scrolls inside a page that does not. */
async function expectTableScrollsWhole(page: Page, table: Locator): Promise<void> {
  await expect(table).toBeVisible()
  expect(await cutWords(table.locator('th, td'))).toEqual([])
  expect(await table.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0)
  await table.evaluate((element) => element.scrollTo({ left: 40 }))
  expect(await table.evaluate((element) => element.scrollLeft)).toBe(40)
  expect(await pageWidth(page)).toBe(390)
}

test('on a phone, the words of a table stay whole and it scrolls in place, in the app and on the public page', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  const columns = [' a long column |', ' --- |', ' some words |'].map((cell) => `|${cell.repeat(6)}`)
  const address = `https://example.test/${'path'.repeat(20)}`
  await createNote(
    page,
    'Tables',
    `${columns.join('\n')}\n\n| Name | Address |\n| --- | --- |\n| Docs | ${address} |\n\nOutside: ${address}\n`
  )
  const url = await share(page)
  await shareDialog(page).getByRole('button', { name: 'Close' }).click()

  // A phone shows one level at a time: the notes, then the note.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: /^All notes/ }).click()
  await noteList(page).getByRole('button', { name: 'Tables' }).click()
  await panel(page).getByRole('button', { name: 'Preview', exact: true }).click()
  const visitor = await openAsVisitor(browser, url)
  await visitor.setViewportSize({ width: 390, height: 844 })

  for (const [shown, body] of [
    [page, panel(page).getByTestId('note-preview')],
    [visitor, publicBody(visitor)],
  ] as const) {
    await expect(body.getByRole('table')).toHaveCount(2)
    await expectTableScrollsWhole(shown, body.getByRole('table').first())
    await expectTableScrollsWhole(shown, body.getByRole('table').last())
    // Outside a table, an address without a space is still cut into lines.
    expect(await cutWords(body.locator('p').last())).toEqual([address])
  }
  await page.context().close()
  await visitor.context().close()
})

test('the public page opens in English, keeps the language chosen and can be retried after a network error', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'Bilingual', 'Text.\n\n```ts\nconst answer = 42 // why\n```\n')
  const url = await share(page)
  await page.context().close()

  // French browser, dark system theme.
  const context = await browser.newContext({ locale: 'fr-FR', colorScheme: 'dark' })
  const visitor = await context.newPage()
  let failing = true
  await visitor.route('**/api/shared/**', (route) => (failing ? route.abort() : route.continue()))
  await visitor.goto(url)

  await expect(visitor.getByRole('heading', { name: 'The note could not be loaded' })).toBeVisible()
  failing = false
  await visitor.getByRole('button', { name: 'Try again' }).click()
  await expect(visitor.getByRole('heading', { level: 1, name: 'Bilingual' })).toBeVisible()
  await expect(visitor.getByText(/Last updated on/)).toBeVisible()
  await expect(visitor.locator('html')).toHaveAttribute('lang', 'en')
  await expect(visitor.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await violations(visitor)).toEqual([])

  await visitor.getByLabel('Language').selectOption('fr')
  await expect(visitor.getByText(/Dernière mise à jour/)).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByText(/Dernière mise à jour/)).toBeVisible()
  await expect(visitor.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(visitor.getByRole('contentinfo').getByRole('link')).toHaveAttribute(
    'href',
    `https://${brand.domain}/fr/`
  )
  await context.close()
})

test('the code blocks of the public page follow the light or dark mode of the visitor, light on paper', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  const code = [
    '```ts',
    '// a comment',
    'export class Note {',
    "  title: string = 'text'",
    '  read(id: number) { return this.find(id, 42) }',
    '}',
    '```',
    '',
    '```diff',
    '-old',
    '+new',
    '```',
  ].join('\n')
  await createNote(page, 'Shared code', `Text.\n\n${code}\n`)
  const url = await share(page)
  await page.context().close()

  const context = await browser.newContext({ colorScheme: 'light' })
  const visitor = await context.newPage()
  await visitor.goto(url)
  const block = publicBody(visitor).locator('.code-block').first()
  const word = (role: string) => publicBody(visitor).locator(`.syntax-${role}`).first()
  await expect(word('keyword')).toBeVisible()
  await expect(word('inserted')).toBeVisible()

  const expectCode = async (theme: 'light' | 'dark') => {
    await settledColors(visitor)
    await expect(block).toHaveCSS('background-color', rgb(themePalettes[theme].surface))
    await expect(block.locator('pre')).toHaveCSS('color', rgb(themePalettes[theme].ink))
    for (const role of ['keyword', 'string', 'constant', 'function', 'type', 'comment'] as const) {
      await expect(word(role), role).toHaveCSS('color', rgb(codePalettes[theme][role]))
    }
    await expect(word('deleted')).toHaveCSS('color', rgb(themePalettes[theme].danger))
    await expect(word('inserted')).toHaveCSS('color', rgb(themePalettes[theme].success))
  }

  await expectCode('light')
  expect(await violations(visitor)).toEqual([])

  // The page is open when the system goes dark: no new render.
  await visitor.emulateMedia({ colorScheme: 'dark' })
  await expect(visitor.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expectCode('dark')
  // Every word at 4.5:1 on the block (axe, color contrast included).
  expect(await violations(visitor)).toEqual([])

  await visitor.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expectCode('light')
  await context.close()
})

test('offline, a public link cannot be created and nothing is queued; the dialog works from the keyboard', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  await createNote(page, 'Stays private', 'Not for everyone.')
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  await page.context().setOffline(true)
  // From the command palette, keyboard only.
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await palette.getByRole('combobox').fill('>Share the note')
  await expect(palette.getByRole('option').first()).toContainText('Share the note')
  await page.keyboard.press('Enter')

  await expect(shareDialog(page)).toBeVisible()
  await expect(shareDialog(page).getByRole('button', { name: 'Create public link' })).toBeDisabled()
  await expect(shareDialog(page).getByTestId('share-offline')).toContainText('You are offline')
  expect(await violations(page)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(shareDialog(page)).toBeHidden()
  await expect(panel(page).getByTestId('shared-badge')).toHaveCount(0)

  // Back online: nothing was queued, the note is still private and can now be shared.
  await page.context().setOffline(false)
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)
  await openShareDialog(page)
  await expect(shareDialog(page).getByTestId('copyable-value')).toHaveCount(0)
  await expect(shareDialog(page).getByRole('button', { name: 'Create public link' })).toBeEnabled()
  await page.context().close()
})

test('an image of a shared note is shown to the visitor from the public route of the link', async ({
  browser,
}) => {
  const page = await openSignedIn(browser)
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('With a picture')
  await pastePng(content(page), 'holiday.png')
  await expect(content(page)).toContainText('![holiday](attachment:')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  const id = /attachment:([0-9a-f-]{36})/.exec((await content(page).textContent()) ?? '')?.[1] ?? ''
  await expect.poll(() => attachmentStatus(page, id), { timeout: 30_000 }).toBe(200)
  const url = await share(page)
  const slug = url.split('/').at(-1) ?? ''

  const visitor = await openAsVisitor(browser, url)

  const image = publicBody(visitor).locator('img')
  await expectImageShown(image)
  await expect(image).toHaveAttribute('src', `/api/shared/${slug}/attachments/${id}`)
  await expect(image).toHaveAttribute('alt', 'holiday')
  await expect(image).not.toHaveAttribute('role', 'button')
  // The account's own route stays closed to the visitor.
  expect(
    await visitor.evaluate(
      async (attachmentId) => (await fetch(`/api/attachments/${attachmentId}`)).status,
      id
    )
  ).toBe(401)
  await page.context().close()
  await visitor.context().close()
})
