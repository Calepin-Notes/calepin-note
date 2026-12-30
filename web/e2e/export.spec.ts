import { copyFile, readFile } from 'node:fs/promises'
import { expect, test, type Browser, type Download, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { brand } from '@calepin/shared'
import { seedNotes } from './seed'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'
import { expectPushed } from './synced'

let email: string

/**
 * Exports (SPEC §7, §8.8): everything, a notebook or a note, built in the
 * browser from the local database. One account for the file; each test
 * creates its own uniquely named notes and only asserts on those.
 */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'export')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
})

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const panel = (page: Page) => page.getByTestId('note-panel')
const unique = () => String(Date.now()).slice(-6)

async function createNote(page: Page, title: string, body = ''): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const titleField = panel(page).getByRole('textbox', { name: 'Title' })
  await expect(titleField).toBeFocused()
  await titleField.fill(title)
  if (body) await panel(page).getByRole('textbox', { name: 'Content' }).fill(body)
  await expect(page.getByTestId('note-list').getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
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
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

/** Runs `action` and returns the download it starts. */
async function downloadOf(page: Page, action: () => Promise<void>): Promise<Download> {
  const [download] = await Promise.all([page.waitForEvent('download'), action()])
  return download
}

async function downloadedText(download: Download): Promise<string> {
  return readFile(await download.path(), 'utf8')
}

async function unzipDownload(download: Download): Promise<Record<string, string>> {
  const entries = unzipSync(new Uint8Array(await readFile(await download.path())))
  return Object.fromEntries(Object.entries(entries).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

async function exportEverything(page: Page): Promise<Download> {
  await openSettingsTab(page, 'Notes')
  const download = await downloadOf(page, () =>
    page.getByRole('button', { name: 'Export everything' }).click()
  )
  await expect(page.getByRole('status').getByTestId('export-notice')).toContainText(
    download.suggestedFilename()
  )
  return download
}

test('export everything as a ZIP mirroring the notebooks, with YAML front matter', async ({ page }) => {
  const id = unique()
  await createNotebook(page, `Work ${id}`)
  await createNotebook(page, 'Projects', `Work ${id}`)
  await createNote(page, `Roadmap: Q3 ${id}`, '# Goals\n\n- ship')
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('plans')
  await panel(page).getByRole('combobox', { name: 'Tags' }).press('Enter')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#plans')
  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText(`Work ${id}`)).toBeVisible()

  const download = await exportEverything(page)

  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^${brand.slug}-export-\\d{4}-\\d{2}-\\d{2}\\.zip$`)
  )
  const files = await unzipDownload(download)
  expect(Object.keys(files)).toContain(`Work ${id}/`)
  const note = files[`Work ${id}/Projects/Roadmap- Q3 ${id}.md`] ?? ''
  expect(note).toMatch(/^---\nid: "[0-9a-f-]{36}"\n/)
  expect(note).toContain(`title: "Roadmap: Q3 ${id}"`)
  expect(note).toContain(`notebook:\n  - "Work ${id}"\n  - "Projects"\n`)
  expect(note).toContain('tags:\n  - "plans"')
  expect(note).toContain('status: none\npinned: false\n')
  expect(note.endsWith('---\n\n# Goals\n\n- ship')).toBe(true)
})

test('download the full account export built by the server', async ({ page }) => {
  const id = unique()
  await createNotebook(page, `Archive ${id}`)
  await createNote(page, `Server copy ${id}`, '# Kept\n\nby the server')
  await expectPushed(page)
  await openSettingsTab(page, 'Notes')

  const download = await downloadOf(page, () =>
    page.getByRole('button', { name: 'Download full export (server)' }).click()
  )

  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^${brand.slug}-account-\\d{4}-\\d{2}-\\d{2}\\.zip$`)
  )
  await expect(page.getByTestId('export-server-status')).toContainText(download.suggestedFilename())
  const files = await unzipDownload(download)
  const note = files[`notes/Archive ${id}/Server copy ${id}.md`] ?? ''
  expect(note).toContain(`title: "Server copy ${id}"`)
  expect(note).toContain(`notebook:\n  - "Archive ${id}"\n`)
  expect(note.endsWith('---\n\n# Kept\n\nby the server')).toBe(true)
  const account = JSON.parse(files['account.json'] ?? '{}') as {
    profile: { email: string }
    notes: Array<{ path: string }>
  }
  expect(account.profile.email).toBe(email)
  expect(account.notes.map((entry) => entry.path)).toContain(`notes/Archive ${id}/Server copy ${id}.md`)
  expect(files['account.json']).not.toContain('password')
})

test('export a notebook with its sub-notebooks from its menu', async ({ page }) => {
  const id = unique()
  await createNotebook(page, `Trip ${id}`)
  await createNotebook(page, 'Days', `Trip ${id}`)
  await createNote(page, `Day one ${id}`, 'Arrival')

  await sidebar(page)
    .getByRole('button', { name: `Actions for Trip ${id}` })
    .click()
  const download = await downloadOf(page, () =>
    page.getByRole('menuitem', { name: 'Export as Markdown (ZIP)' }).click()
  )

  expect(download.suggestedFilename()).toMatch(new RegExp(`^Trip ${id}-\\d{4}-\\d{2}-\\d{2}\\.zip$`))
  const files = await unzipDownload(download)
  expect(Object.keys(files).toSorted()).toEqual([
    `Trip ${id}/`,
    `Trip ${id}/Days/`,
    `Trip ${id}/Days/Day one ${id}.md`,
  ])
})

test('export a note as Markdown and as standalone HTML', async ({ page }) => {
  const title = `Physics ${unique()}`
  const body = 'Some **bold** and $E=mc^2$\n\n```ts\nconst a = 1\n```\n\n```mermaid\ngraph TD\n  A-->B\n```'
  await createNote(page, title, body)
  const actions = async (name: string) => {
    await panel(page).getByRole('button', { name: 'Note actions' }).click()
    await page.getByRole('menuitem', { name }).click()
  }

  const markdown = await downloadOf(page, () => actions('Export as Markdown'))
  expect(markdown.suggestedFilename()).toBe(`${title}.md`)
  const text = await downloadedText(markdown)
  expect(text).toContain(`title: "${title}"`)
  expect(text.endsWith(`---\n\n${body}`)).toBe(true)

  const html = await downloadOf(page, () => actions('Export as HTML'))
  expect(html.suggestedFilename()).toBe(`${title}.html`)
  const document = await downloadedText(html)
  expect(document.startsWith('<!doctype html>')).toBe(true)
  expect(document).toContain(`<title>${title}</title>`)
  expect(document).toContain('<strong>bold</strong>')
  expect(document).toContain('<math')
  expect(document).toMatch(/<pre[^>]*><code><span class="line"><span class="syntax-/)
  expect(document).toMatch(/<svg[^>]*id="diagram-/)
  expect(document).not.toContain('<button')
  expect(document).not.toMatch(/<script|<link|https?:\/\/(?!www\.w3\.org)/)
  expect(document).toContain('<meta http-equiv="Content-Security-Policy"')

  // Opened from disk under its own policy: styles, MathML and the diagram still render.
  const { opened, dialogs } = await openExportedFile(page.context().browser(), html)
  expect(dialogs).toEqual([])
  expect(
    await opened.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)
  ).toEqual([])
  // The colors of the code apply: some token differs from the code block's own color.
  const tokenColors = await opened.evaluate(() => {
    const code = window.document.querySelector('pre code')
    const spans = [...window.document.querySelectorAll('pre code span[class^="syntax-"]')]
    return {
      code: code ? getComputedStyle(code).color : '',
      spans: spans.map((span) => getComputedStyle(span).color),
    }
  })
  expect(tokenColors.spans.some((color) => color !== tokenColors.code)).toBe(true)
  await expect(opened.locator('math').first()).toBeVisible()
  await expect(opened.locator('svg[id^="diagram-"]')).toBeVisible()
  await expect(opened.locator('body')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await opened.close()
})

test('a note that starts with its own title exports it once as HTML', async ({ page }) => {
  const title = `Weekly plan ${unique()}`
  await createNote(page, title, `# ${title}\n\nShip it`)
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: title }).click()
  await panel(page).getByRole('button', { name: 'Note actions' }).click()

  const html = await downloadOf(page, () => page.getByRole('menuitem', { name: 'Export as HTML' }).click())

  const { opened } = await openExportedFile(page.context().browser(), html)
  await expect(opened).toHaveTitle(title)
  await expect(opened.getByRole('heading', { name: title })).toHaveCount(1)
  await expect(opened.getByText('Ship it')).toBeVisible()
  await opened.close()
})

/**
 * Opens a downloaded HTML file from disk in a fresh page, recording every
 * Content Security Policy violation and every dialog (a script that ran).
 */
async function openExportedFile(
  browser: Browser | null,
  download: Download
): Promise<{ opened: Page; dialogs: string[] }> {
  if (!browser) throw new Error('No browser')
  const opened = await browser.newPage()
  const dialogs: string[] = []
  await opened.addInitScript(() => {
    const violations: string[] = []
    Object.assign(window, { cspViolations: violations })
    document.addEventListener('securitypolicyviolation', (event) => violations.push(event.violatedDirective))
  })
  opened.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  // Downloads are stored without an extension: copied as .html so the browser renders it.
  const file = test.info().outputPath(`${Date.now()}.html`)
  await copyFile(await download.path(), file)
  await opened.goto(`file://${file}`)
  await opened.waitForLoadState('load')
  return { opened, dialogs }
}

test('a hostile title and body export as inert HTML', async ({ page }) => {
  const title = `</title><script>alert(1)</script> ${unique()}`
  await createNote(page, title, '<img src=x onerror=alert(1)>\n\n<script>alert(2)</script>')
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: title }).click()
  await panel(page).getByRole('button', { name: 'Note actions' }).click()

  const html = await downloadOf(page, () => page.getByRole('menuitem', { name: 'Export as HTML' }).click())

  const { opened, dialogs } = await openExportedFile(page.context().browser(), html)
  await expect(opened.locator('h1')).toHaveText(title)
  expect(dialogs).toEqual([])
  expect(await opened.locator('script').count()).toBe(0)
  const handlers = await opened.evaluate(() =>
    [...document.querySelectorAll('*')].flatMap((element) =>
      element.getAttributeNames().filter((name) => name.startsWith('on'))
    )
  )
  expect(handlers).toEqual([])
  await opened.close()
})

/**
 * Against the dev server there is no service worker: lazy chunks (the
 * settings page, fflate) cannot load offline, so they are loaded by a
 * first export online. The cold offline start is covered by the "pwa"
 * project (production build with its service worker).
 */
test('export everything while offline', async ({ page, context }) => {
  const title = `Offline safety ${unique()}`
  await createNote(page, title, 'kept')
  await exportEverything(page)
  await context.setOffline(true)
  await expect(page.getByTestId('sync-state')).toContainText('Offline', { timeout: 20_000 })

  const download = await downloadOf(page, () =>
    page.getByRole('button', { name: 'Export everything' }).click()
  )

  const files = await unzipDownload(download)
  expect(files[`Inbox/${title}.md`]?.endsWith('---\n\nkept')).toBe(true)
  await context.setOffline(false)
})

test('a notebook exports as HTML, telling its progress, zipped by the worker', async ({ page }) => {
  const name = `Course ${unique()}`
  const body = Array.from(
    { length: 40 },
    (_, index) => `## Part ${index}\n\n\`\`\`ts\nconst part: number = ${index}\n\`\`\`\n`
  ).join('\n')
  const notes = Array.from({ length: 150 }, (_, index) => ({
    title: `Lesson ${index}`,
    body: `${body}\nLesson **${index}**`,
    updatedAt: new Date().toISOString(),
  }))
  await seedNotes(page, name, notes)
  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText(name)).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
  await sidebar(page)
    .getByRole('button', { name: `Actions for ${name}` })
    .click()

  const [download, worker] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.waitForEvent('worker', { predicate: (started) => started.url().includes('archive') }),
    page.getByRole('menuitem', { name: 'Export as HTML (ZIP)' }).click(),
    expect(page.getByRole('status').getByTestId('export-notice')).toHaveText(/Exporting… \d+ of 150 notes/, {
      timeout: 30_000,
    }),
  ])

  expect(new URL(worker.url()).origin).toBe(new URL(page.url()).origin)
  const files = await unzipDownload(download)
  expect(Object.keys(files).filter((path) => path.endsWith('.html'))).toHaveLength(150)
  expect(files[`${name}/Lesson 7.html`]).toContain('Lesson <strong>7</strong>')
  await expect(page.getByTestId('export-notice')).toContainText('Export complete')
})
