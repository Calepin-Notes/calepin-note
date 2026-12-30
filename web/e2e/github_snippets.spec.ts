import { expect, test, type Page, type Request } from '@playwright/test'
import { signIn, signUp } from './session'
import { openDisplayOptions } from './settings'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'github')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const rawGithub = 'https://raw.githubusercontent.com/**'
const sha = '0123456789abcdef0123456789abcdef01234567'
const fileLines = Array.from({ length: 30 }, (_, index) => `const line${index + 1} = ${index + 1}`)

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const snippet = (page: Page) => preview(page).locator('.github-snippet')
const noteList = (page: Page) => page.getByTestId('note-list')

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

/** Keys of the snippets kept in the local database for one file. */
function cachedSnippets(page: Page, fileName: string): Promise<string[]> {
  return page.evaluate(async (name) => {
    const found: string[] = []
    for (const info of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(info.name ?? '')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('indexedDB'))
      })
      if (db.objectStoreNames.contains('github_snippets')) {
        const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
          const request = db.transaction('github_snippets').objectStore('github_snippets').getAllKeys()
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error ?? new Error('indexedDB'))
        })
        found.push(...keys.map(String).filter((key) => key.includes(name)))
      }
      db.close()
    }
    return found
  }, fileName)
}

test('a link to lines of a file on GitHub shows the code, and still does after a reload without GitHub', async ({
  page,
}) => {
  const requests: Request[] = []
  await page.route(rawGithub, async (route) => {
    requests.push(route.request())
    await route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: `${fileLines.join('\n')}\n`,
    })
  })
  const link = `https://github.com/acme/tools/blob/${sha}/src/main.ts#L10-L12`

  await createNote(page, 'Snippet')
  await page.keyboard.insertText(`See the entry point:\n\n${link}\n`)
  await page.keyboard.press('ControlOrMeta+e')

  await expect(snippet(page).locator('code .line')).toHaveText(fileLines.slice(9, 12))
  await expect(snippet(page).locator('.github-snippet-file')).toHaveText('main.ts · L10-L12')
  await expect(snippet(page).locator('.github-snippet-repo')).toHaveText('acme/tools')
  const title = snippet(page).getByRole('link', { name: /main\.ts/ })
  await expect(title).toHaveAttribute('href', link)
  await expect(title).toHaveAttribute('target', '_blank')
  await expect(title).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(snippet(page).getByRole('button', { name: 'Copy the code' })).toBeVisible()
  // Numbered like on GitHub, and highlighted as TypeScript.
  await expect(snippet(page).locator('pre')).toHaveAttribute('style', /code-line 9/)
  await expect(snippet(page).locator('code [class^="syntax-"]').first()).toBeVisible()
  // The sentence above stays a paragraph.
  await expect(preview(page).getByText('See the entry point:')).toBeVisible()

  // One request, to the raw file, with no cookie nor referrer.
  expect(requests).toHaveLength(1)
  expect(requests[0]?.url()).toBe(`https://raw.githubusercontent.com/acme/tools/${sha}/src/main.ts`)
  const headers = await requests[0]?.allHeaders()
  expect(headers?.cookie).toBeUndefined()
  expect(headers?.referer).toBeUndefined()

  // GitHub is now out of reach: the code comes from the local database.
  await page.unroute(rawGithub)
  let blocked = 0
  await page.route(rawGithub, (route) => {
    blocked += 1
    return route.abort('internetdisconnected')
  })
  await reopen(page, 'Snippet')

  await expect(snippet(page).locator('code .line')).toHaveText(fileLines.slice(9, 12))
  await expect(snippet(page).locator('.github-snippet-file')).toHaveText('main.ts · L10-L12')
  // A commit never changes: it was not even asked for again.
  expect(blocked).toBe(0)
})

test('a file GitHub does not have keeps its link, with a message', async ({ page }) => {
  await page.route(rawGithub, (route) =>
    route.fulfill({
      status: 404,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: '404: Not Found',
    })
  )
  const link = 'https://github.com/acme/tools/blob/main/missing.py#L3'

  await createNote(page, 'Missing snippet')
  await page.keyboard.insertText(`${link}\n`)
  await page.keyboard.press('ControlOrMeta+e')

  await expect(snippet(page)).toContainText('File or lines not found')
  await expect(snippet(page).getByRole('link', { name: /missing\.py · L3/ })).toHaveAttribute('href', link)
  await expect(snippet(page).locator('pre')).toHaveCount(0)

  await reopen(page, 'Missing snippet')

  await expect(snippet(page).getByRole('link', { name: /missing\.py · L3/ })).toHaveAttribute('href', link)
  await expect(snippet(page)).toContainText('File or lines not found')
})

test('a GitHub link inside a sentence stays an ordinary link', async ({ page }) => {
  let asked = 0
  await page.route(rawGithub, (route) => {
    asked += 1
    return route.abort()
  })
  const link = `https://github.com/acme/tools/blob/${sha}/src/main.ts#L1`

  await createNote(page, 'Inline link')
  await page.keyboard.insertText(`Look at ${link} first\n`)
  await page.keyboard.press('ControlOrMeta+e')

  await expect(preview(page).getByRole('link', { name: link })).toBeVisible()
  await expect(snippet(page)).toHaveCount(0)
  expect(asked).toBe(0)
})

test('with GitHub snippets turned off, the link stays a link, GitHub is not contacted and the setting survives a reload', async ({
  page,
}) => {
  let asked = 0
  await page.route(rawGithub, async (route) => {
    asked += 1
    await route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: `${fileLines.join('\n')}\n`,
    })
  })
  const link = `https://github.com/acme/tools/blob/${sha}/src/off.ts#L2-L3`
  const toggle = page.getByRole('checkbox', { name: 'GitHub snippets' })

  await createNote(page, 'Snippets off')
  await openDisplayOptions(page)
  await expect(toggle).toBeChecked()
  await expect(page.getByText(/this device contacts GitHub/)).toBeVisible()
  await toggle.uncheck()
  await page.keyboard.press('Escape')
  await content(page).click()
  await page.keyboard.insertText(`${link}\n`)
  await page.keyboard.press('ControlOrMeta+e')

  await expect(preview(page).getByRole('link', { name: link })).toHaveAttribute('href', link)
  await expect(snippet(page)).toHaveCount(0)

  await reopen(page, 'Snippets off')

  await expect(preview(page).getByRole('link', { name: link })).toBeVisible()
  await expect(snippet(page)).toHaveCount(0)
  expect(asked).toBe(0)
  await openDisplayOptions(page)
  await expect(toggle).not.toBeChecked()

  // Back on: the open note is rendered again, with the code this time.
  await toggle.check()
  await expect(snippet(page).locator('code .line')).toHaveText(fileLines.slice(1, 3))
  expect(asked).toBe(1)
})

test('typing a range of lines asks GitHub once and keeps one snippet on the device', async ({ page }) => {
  let asked = 0
  await page.route(rawGithub, async (route) => {
    asked += 1
    await route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: `${fileLines.join('\n')}\n`,
    })
  })

  await createNote(page, 'Typed range')
  await panel(page).getByRole('button', { name: 'Side by side' }).click()
  await content(page).click()
  await page.keyboard.insertText(`https://github.com/acme/tools/blob/${sha}/src/typed.ts`)
  await page.keyboard.type('#L10-L20', { delay: 200 })

  await expect(snippet(page).locator('code .line')).toHaveText(fileLines.slice(9, 20))
  expect(asked).toBe(1)
  expect(await cachedSnippets(page, 'typed.ts')).toEqual([`acme/tools@${sha}:src/typed.ts#L10-L20`])

  await reopen(page, 'Typed range')

  await expect(snippet(page).locator('code .line')).toHaveText(fileLines.slice(9, 20))
  expect(asked).toBe(1)
})

test('a binary file shows a message instead of garbled text', async ({ page }) => {
  await page.route(rawGithub, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48]),
    })
  )
  const link = `https://github.com/acme/tools/blob/${sha}/logo.png#L1`

  await createNote(page, 'Binary snippet')
  await page.keyboard.insertText(`${link}\n`)
  await page.keyboard.press('ControlOrMeta+e')

  await expect(snippet(page)).toContainText('Binary file: no lines to show')
  await expect(snippet(page).getByRole('link', { name: /logo\.png · L1/ })).toHaveAttribute('href', link)
  await expect(snippet(page).locator('pre')).toHaveCount(0)

  await reopen(page, 'Binary snippet')

  await expect(snippet(page)).toContainText('Binary file: no lines to show')
  expect(await cachedSnippets(page, 'logo.png')).toEqual([])
})
