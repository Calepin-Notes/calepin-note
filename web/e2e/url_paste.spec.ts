import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'
import { openDisplayOptions, openSettingsTab } from './settings'

/**
 * Paste of a web address (SPEC §8.2): written at once, titled in the
 * background by the server (mocked here: no test goes out on the network),
 * and a device setting that turns the lookup off.
 */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'urlpaste')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const address = 'https://example.test/page'
const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const noteList = (page: Page) => page.getByTestId('note-list')
const titleToggle = (page: Page) => page.getByRole('checkbox', { name: 'Title of pasted links' })

async function createNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
}

/** Waits for the autosave, reloads and opens the note again. */
async function reopen(page: Page, title: string): Promise<void> {
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
}

/** Pastes text into the editor, as the clipboard would. */
async function pasteText(page: Page, text: string): Promise<void> {
  await content(page).evaluate((element, pasted) => {
    const transfer = new DataTransfer()
    transfer.setData('text/plain', pasted)
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
    )
  }, text)
}

interface TitleRoute {
  requests: string[]
  /** Lets the held answers go. */
  release: () => void
}

/** Answers `POST /api/url-title` in place of the server, once released. */
async function mockTitle(page: Page, title: string | null): Promise<TitleRoute> {
  const requests: string[] = []
  let release: () => void = () => undefined
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/url-title', async (route) => {
    requests.push((route.request().postDataJSON() as { url: string }).url)
    await released
    await route.fulfill({ json: { title } })
  })
  return { requests, release }
}

test('a pasted address is written at once, gets the title of its page and survives a reload', async ({
  page,
}) => {
  const lookup = await mockTitle(page, 'Example [Domain]')
  await createNote(page, 'Pasted link')
  await page.keyboard.insertText('Read ')

  await pasteText(page, address)

  await expect(content(page)).toHaveText(`Read ${address}`)
  const choice = page.getByRole('group', { name: 'Link format (Alt+F10)' })
  await expect(choice.getByRole('button', { name: 'Link with title' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(choice.getByRole('button', { name: 'Address only' })).toBeVisible()

  lookup.release()

  await expect(content(page)).toHaveText(`Read [Example \\[Domain\\]](${address})`)
  expect(lookup.requests).toEqual([address])

  await reopen(page, 'Pasted link')
  await expect(content(page)).toHaveText(`Read [Example \\[Domain\\]](${address})`)
  await page.keyboard.press('ControlOrMeta+e')
  const link = panel(page).getByTestId('note-preview').getByRole('link', { name: 'Example [Domain]' })
  await expect(link).toHaveAttribute('href', address)
  await page.keyboard.press('ControlOrMeta+e')
})

test('an address with a query string is never sent: it stays as pasted, or between angle brackets', async ({
  page,
}) => {
  const lookup = await mockTitle(page, 'Signed in')
  lookup.release()
  const oneTime = 'https://example.test/sign-in?token=abc'
  await createNote(page, 'One-time link')
  await page.keyboard.insertText('Read ')

  await pasteText(page, oneTime)
  const choice = page.getByRole('group', { name: 'Link format (Alt+F10)' })
  await expect(choice.getByRole('button')).toHaveText(['Address only', 'In angle brackets'])
  await choice.getByRole('button', { name: 'In angle brackets' }).click()
  await expect(choice).toBeHidden()
  await page.keyboard.insertText(' and ')
  // A second paste, looked up: its answer shows that the first one was not asked.
  await pasteText(page, address)

  await expect(content(page)).toHaveText(`Read <${oneTime}> and [Signed in](${address})`)
  expect(lookup.requests).toEqual([address])

  await reopen(page, 'One-time link')
  await expect(content(page)).toHaveText(`Read <${oneTime}> and [Signed in](${address})`)
})

test('the format choice keeps the address bare, from the keyboard', async ({ page }) => {
  const lookup = await mockTitle(page, 'Example Domain')
  await createNote(page, 'Bare by choice')

  await pasteText(page, address)
  await page.keyboard.press('Alt+F10')
  await expect(page.getByRole('button', { name: 'Link with title' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  lookup.release()

  await expect(page.getByRole('group', { name: 'Link format (Alt+F10)' })).toBeHidden()
  await expect(content(page)).toBeFocused()
  await page.keyboard.insertText(' stays')
  await expect(content(page)).toHaveText(`${address} stays`)

  await reopen(page, 'Bare by choice')
  await expect(content(page)).toHaveText(`${address} stays`)
})

test('a lookup that never answers is stopped after 8 seconds and the address stays bare', async ({
  page,
}) => {
  await mockTitle(page, 'Never given')
  await createNote(page, 'Too slow')
  const stopped = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith('/api/url-title'),
    timeout: 15_000,
  })

  await pasteText(page, address)

  expect((await stopped).failure()?.errorText).toBe('net::ERR_ABORTED')
  await page.keyboard.insertText(' stays')
  await expect(content(page)).toHaveText(`${address} stays`)

  await reopen(page, 'Too slow')
  await expect(content(page)).toHaveText(`${address} stays`)
})

test('with the lookup turned off, nothing is sent, the address stays bare and the setting survives a reload', async ({
  page,
}) => {
  const lookup = await mockTitle(page, 'Example Domain')
  lookup.release()
  await createNote(page, 'No lookup')
  await openDisplayOptions(page)
  await expect(titleToggle(page)).toBeChecked()
  await expect(page.getByText(/A pasted web address is sent to the .+ server/)).toBeVisible()
  await titleToggle(page).uncheck()
  await page.keyboard.press('Escape')
  await content(page).click()

  await pasteText(page, address)
  await page.keyboard.insertText(' done')

  await expect(content(page)).toHaveText(`${address} done`)
  await expect(page.getByRole('group', { name: 'Link format (Alt+F10)' })).toBeHidden()

  await reopen(page, 'No lookup')
  await expect(content(page)).toHaveText(`${address} done`)
  expect(lookup.requests).toEqual([])
  await openDisplayOptions(page)
  await expect(titleToggle(page)).not.toBeChecked()
  // Back on for the other tests of the account's device.
  await titleToggle(page).check()
})

test('an address followed by several closing characters still gets its title', async ({ page }) => {
  const lookup = await mockTitle(page, 'Example Domain')
  await createNote(page, 'In parentheses')
  await page.keyboard.insertText('(see ')

  await pasteText(page, address)
  await page.keyboard.type(').')
  await expect(content(page)).toHaveText(`(see ${address}).`)
  lookup.release()

  await expect(content(page)).toHaveText(`(see [Example Domain](${address})).`)
  await reopen(page, 'In parentheses')
  await expect(content(page)).toHaveText(`(see [Example Domain](${address})).`)
})

test('the link settings of the Settings page and of the editor are the same, kept after a reload', async ({
  page,
}) => {
  const snippetsToggle = page.getByRole('checkbox', { name: 'GitHub snippets' })
  await createNote(page, 'Same settings')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await openSettingsTab(page, 'Notes')
  await expect(titleToggle(page)).toBeChecked()
  await titleToggle(page).uncheck()
  await snippetsToggle.uncheck()
  await page.reload()
  await expect(titleToggle(page)).not.toBeChecked()
  await expect(snippetsToggle).not.toBeChecked()

  await page.goto('/')
  await noteList(page).getByRole('button', { name: 'Same settings' }).click()
  await openDisplayOptions(page)
  await expect(titleToggle(page)).not.toBeChecked()
  await expect(snippetsToggle).not.toBeChecked()
  await titleToggle(page).check()
  await page.keyboard.press('Escape')

  await openSettingsTab(page, 'Notes')
  await expect(titleToggle(page)).toBeChecked()
  await expect(snippetsToggle).not.toBeChecked()
})
