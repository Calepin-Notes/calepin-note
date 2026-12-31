import { readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath, URL } from 'node:url'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { brand } from '@calepin/shared/brand'
import { accountButton, signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * Offline app (SPEC §7, §12): runs against the production build served by
 * `vite preview` (project "pwa"), where the service worker precaches the
 * app shell. Each test has its own browser context, hence its own worker.
 */
let email: string

/** Service worker of the build served by `vite preview` (vite.config.ts outDir). */
const builtWorker = fileURLToPath(new URL('../../server/public/sw.js', import.meta.url))

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'offline')
  await page.close()
})

/** A cycle runs 2 s after a write; leave room for slow machines. */
const syncTimeout = { timeout: 20_000 }

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const noteList = (page: Page) => page.getByTestId('note-list')
const syncState = (page: Page) => page.getByTestId('sync-state')
const notebookTree = (page: Page) => page.getByTestId('notebook-tree')

/**
 * Signs in, then reloads once the service worker is active (its precache
 * complete): from then on the worker controls the page.
 */
async function openControlledApp(
  browser: Browser,
  account = email
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signIn(page, account, { goto: true })
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
  return { context, page }
}

/** Cuts the network and starts the app again from the service worker cache. */
async function reloadOffline(context: BrowserContext, page: Page): Promise<void> {
  await context.setOffline(true)
  await page.reload()
  await expect(accountButton(page, email)).toBeVisible()
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
  await page.keyboard.insertText(body)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

test('opens offline, creates and edits a note that survives reloads, then syncs it once online', async ({
  browser,
}) => {
  const title = `Offline note ${Date.now()}`
  const { context, page } = await openControlledApp(browser)

  await reloadOffline(context, page)
  await expect(syncState(page)).toHaveText('Offline', syncTimeout)
  await createNote(page, title, 'Written in airplane mode')
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(', then edited')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await expect(syncState(page)).toHaveText('Offline')

  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(content(page)).toHaveText('Written in airplane mode, then edited')
  await expect(syncState(page)).toHaveText('Offline')

  await context.setOffline(false)
  await expect(syncState(page)).toHaveText('Synced', syncTimeout)

  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signIn(otherPage, email, { goto: true })
  await noteList(otherPage).getByRole('button', { name: title }).click()
  await expect(content(otherPage)).toHaveText('Written in airplane mode, then edited')
  await other.close()
  await context.close()
})

test('renders highlighted code, math and diagrams offline', async ({ browser }) => {
  const { context, page } = await openControlledApp(browser)
  await reloadOffline(context, page)

  await createNote(
    page,
    `Offline rendering ${Date.now()}`,
    '```ts\nconst answer = 42\n```\n\n$$\nE = mc^2\n$$\n\n```mermaid\ngraph TD\n  A --> B\n```\n'
  )
  await page.keyboard.press('ControlOrMeta+e')

  await expect(preview(page).locator('.code-block figcaption')).toContainText('ts')
  await expect(preview(page).locator('.code-block code [class^="syntax-"]').first()).toBeVisible()
  await expect(preview(page).locator('.katex').first()).toBeVisible()
  await expect(preview(page).locator('.diagram-canvas svg')).toBeVisible()
  await context.close()
})

test('draws every kind of diagram offline that does not ask for the ELK layout', async ({ browser }) => {
  const { context, page } = await openControlledApp(browser)
  await reloadOffline(context, page)
  const sources = [
    'graph TD\n  A --> B',
    'classDiagram\n  Animal <|-- Duck',
    'stateDiagram-v2\n  [*] --> Still',
    'erDiagram\n  CUSTOMER ||--o{ ORDER : places',
    'requirementDiagram\n  requirement r {\n    id: 1\n  }\n  element e {\n    type: sim\n  }\n  e - satisfies -> r',
    'mindmap\n  root\n    A\n    B',
    'swimlane-beta\n  subgraph one\n    A --> B\n  end',
    'sequenceDiagram\n  A->>B: hi',
  ]

  await createNote(
    page,
    `Offline diagrams ${Date.now()}`,
    sources.map((source) => `\`\`\`mermaid\n${source}\n\`\`\`\n`).join('\n')
  )
  await page.keyboard.press('ControlOrMeta+e')

  await expect(preview(page).locator('.diagram-canvas svg')).toHaveCount(sources.length)
  await expect(preview(page).locator('.diagram-error')).toHaveCount(0)
  await context.close()
})

test('draws an ELK diagram offline once it was drawn online, and says so before that', async ({
  browser,
}) => {
  const { context, page } = await openControlledApp(browser)
  const title = `ELK diagram ${Date.now()}`
  const elkFiles = () =>
    page.evaluate(async () => {
      const names = await caches.keys()
      const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()))
      return requests.flat().filter((request) => request.url.includes('/assets/elk-')).length
    })
  const diagrams = preview(page).locator('.diagram-canvas')
  await reloadOffline(context, page)
  // Not downloaded with the app: 1.5 MB that few notes need.
  expect(await elkFiles()).toBe(0)

  await createNote(
    page,
    title,
    '```mermaid\ngraph TD\n  A --> B\n```\n\n```mermaid\n---\nconfig:\n  layout: elk\n---\ngraph TD\n  C --> D\n```\n'
  )
  await page.keyboard.press('ControlOrMeta+e')
  await expect(diagrams.nth(0).locator('svg')).toBeVisible()
  await expect(diagrams.nth(1).locator('.diagram-error')).toContainText('Connect to the internet')
  await expect(diagrams.nth(1).locator('.diagram-source')).toContainText('C --> D')
  await expect(page.getByText('Syntax error in text')).toHaveCount(0)

  await context.setOffline(false)
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(diagrams.nth(1).locator('svg')).toBeVisible()
  await expect.poll(elkFiles).toBe(1)

  await reloadOffline(context, page)
  await noteList(page).getByRole('button', { name: title }).click()
  await expect(diagrams.nth(1).locator('svg')).toBeVisible()
  await context.close()
})

test('reaches the settings offline and shows the persistent storage state', async ({ browser }) => {
  const { context, page } = await openControlledApp(browser)
  await reloadOffline(context, page)

  await openSettingsTab(page, 'Notes')

  await expect(page).toHaveURL(/\/settings\/notes$/)
  await expect(page.getByRole('heading', { name: 'Storage and offline' })).toBeVisible()
  await expect(page.getByTestId('storage-persistence-state')).toHaveText(/^(Granted|Not granted)$/)
  await expect(page.getByTestId('storage-usage')).toContainText('available')
  await expect(page.getByTestId('export-all')).toBeEnabled()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Storage and offline' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(notebookTree(page).getByText('Inbox')).toBeVisible()
  await context.close()
})

test('exports everything as a ZIP from a cold offline start', async ({ browser }) => {
  const title = `Offline export ${Date.now()}`
  const { context, page } = await openControlledApp(browser)
  await reloadOffline(context, page)
  await createNote(page, title, 'Kept safe offline')
  await openSettingsTab(page, 'Notes')

  // The worker's file comes from the precache.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.waitForEvent('worker', { predicate: (started) => started.url().includes('archive') }),
    page.getByRole('button', { name: 'Export everything' }).click(),
  ])

  const entries = unzipSync(new Uint8Array(await readFile(await download.path())))
  const note = strFromU8(entries[`Inbox/${title}.md`] ?? new Uint8Array())
  expect(note).toContain(`title: "${title}"`)
  expect(note).toContain('Kept safe offline')
  await context.close()
})

test('serves the web app manifest built from the brand file', async ({ page }) => {
  await page.goto('/login')

  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = (await (await page.request.get(href ?? '')).json()) as Record<string, unknown>

  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', id: '/' })
  expect(manifest.icons).toHaveLength(3)
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2)
})

test('offers to reload when a new version is deployed, and reloads on demand only', async ({ browser }) => {
  const { context, page } = await openControlledApp(browser)
  const title = `Kept across the update ${Date.now()}`
  await createNote(page, title, 'Saved before the reload')
  const original = await readFile(builtWorker, 'utf8')
  // Gone on any reload: tells whether the page reloaded on its own.
  await page.evaluate(() => Object.assign(window, { e2eSameDocument: true }))
  const sameDocument = () => page.evaluate(() => 'e2eSameDocument' in window)

  try {
    // A new deployment: the same worker with different bytes.
    await writeFile(builtWorker, `${original}\n// next version`)
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      await registration?.update()
    })
    const banner = page.getByTestId('app-update')
    await expect(banner).toContainText('A new version is available.', syncTimeout)
    // Intentional fixed wait: a negative assertion (the page must NOT reload
    // on its own) has no event to wait for, so it is bounded in time. One
    // second is longer than the worker takes to activate and reload once
    // the update is found.
    await page.waitForTimeout(1_000)
    expect(await sameDocument()).toBe(true)
    await banner.getByRole('button', { name: 'Reload' }).click()

    await expect(banner).not.toContainText('A new version is available.')
    await expect.poll(sameDocument).toBe(false)
    await expect(accountButton(page, email)).toBeVisible()
    await noteList(page).getByRole('button', { name: title }).click()
    await expect(content(page)).toHaveText('Saved before the reload')
  } finally {
    await writeFile(builtWorker, original)
    await context.close()
  }
})

test('an installation takes the language chosen in the app, offline too, and stays the same app', async ({
  browser,
}) => {
  // An account of its own: the language is kept on the account.
  const visitor = await browser.newPage()
  const reader = await signUp(visitor, 'offline-language')
  await visitor.close()
  const { context, page } = await openControlledApp(browser, reader)
  const client = await context.newCDPSession(page)
  /** What Chromium reads to install the app; `id`, `start_url` and `scope` make its identity. */
  const installed = async () => {
    const { url, data, errors } = await client.send('Page.getAppManifest')
    const { lang, description, id, start_url, scope } = JSON.parse(data ?? '{}') as Record<string, string>
    return { path: new URL(url).pathname, lang, description, errors, identity: { id, start_url, scope } }
  }
  const english = await installed()
  expect(english).toMatchObject({ path: '/manifest.webmanifest', lang: 'en', description: brand.tagline.en })

  await accountButton(page, reader).click()
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await expect.poll(async () => (await installed()).path).toBe('/manifest.fr.webmanifest')
  await context.setOffline(true)
  await page.reload()

  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect.poll(installed).toEqual({
    path: '/manifest.fr.webmanifest',
    lang: 'fr',
    description: brand.tagline.fr,
    errors: [],
    identity: english.identity,
  })
  expect(english.identity.id).toBe('/')
  await context.close()
})

/** A second tab of the same browser, on the notes too. */
async function openSecondTab(context: BrowserContext): Promise<Page> {
  const tab = await context.newPage()
  await tab.goto('/')
  await expect(notebookTree(tab).getByText('Inbox')).toBeVisible()
  return tab
}

test('a version activated in one tab leaves the other open, its draft saved when it reloads or misses a file', async ({
  browser,
}) => {
  const { context, page } = await openControlledApp(browser)
  const title = `Typing in the other tab ${Date.now()}`
  const other = await openSecondTab(context)
  await createNote(other, title, 'First words')
  await other.evaluate(() => Object.assign(window, { e2eSameDocument: true }))
  const sameDocument = () => other.evaluate(() => 'e2eSameDocument' in window)
  const original = await readFile(builtWorker, 'utf8')
  const assets = fileURLToPath(new URL('../../server/public/assets/', import.meta.url))
  const statsPage = (await readdir(assets)).find((name) => /^StatsPage-.*\.js$/.test(name)) ?? ''

  try {
    await writeFile(builtWorker, `${original}\n// next version`)
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update()
    })
    await page.getByTestId('app-update').getByRole('button', { name: 'Reload' }).click(syncTimeout)

    const banner = other.getByTestId('app-update')
    await expect(banner).toContainText('updated in another tab', syncTimeout)
    await content(other).click()
    await other.keyboard.press('ControlOrMeta+End')
    await other.keyboard.insertText(', and more')
    expect(await sameDocument()).toBe(true)

    // The new version has no such file any more, neither on the server nor in the worker.
    await rename(`${assets}${statsPage}`, `${assets}${statsPage}.gone`)
    await other.evaluate(async (name) => {
      for (const key of await caches.keys()) {
        const cache = await caches.open(key)
        for (const request of await cache.keys()) if (request.url.includes(name)) await cache.delete(request)
      }
    }, statsPage)
    await other.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Statistics' }).click()
    await expect(banner).toContainText('Reload', syncTimeout)
    await expect(content(other)).toHaveText('First words, and more')
    expect(await sameDocument()).toBe(true)

    await banner.getByRole('button', { name: 'Reload' }).click()

    // Unlike a polled `evaluate`, survives the navigation under way.
    await other.waitForFunction(() => !('e2eSameDocument' in window))
    await noteList(other).getByRole('button', { name: title }).click()
    await expect(content(other)).toHaveText('First words, and more')
    await expect(banner).toHaveText('')
  } finally {
    await rename(`${assets}${statsPage}.gone`, `${assets}${statsPage}`).catch(() => undefined)
    await writeFile(builtWorker, original)
    await context.close()
  }
})

test('a tab left on an old version saves its draft and gives the database up to a newer one', async ({
  browser,
}) => {
  const { context, page } = await openControlledApp(browser)
  const title = `Typed before the upgrade ${Date.now()}`
  await createNote(page, title, 'First words')
  const newer = await context.newPage()
  // Same origin, without the app: it plays the newer version.
  await newer.goto('/favicon.svg')

  await content(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(', and more')
  const bodies = await newer.evaluate(async () => {
    const [stored] = await indexedDB.databases()
    if (!stored?.name || !stored.version) throw new Error('No database')
    const { name, version } = stored
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, version + 10)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(new Error('Not upgraded'))
    })
    const rows = await new Promise<{ body: string }[]>((resolve) => {
      const request = db.transaction('notes').objectStore('notes').getAll()
      request.onsuccess = () => resolve(request.result)
    })
    // Stays open: the old tab must not have opened it again behind its back.
    return rows.map((row) => row.body)
  })

  expect(bodies).toContain('First words, and more')
  const notice = page.getByTestId('library-error')
  await expect(notice).toContainText('updated in another tab')
  await expect(notice.getByRole('button', { name: 'Reload' })).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await context.close()
})
