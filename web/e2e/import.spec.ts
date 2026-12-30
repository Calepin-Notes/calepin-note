import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Download, type Locator, type Page } from '@playwright/test'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { attachmentStatus, expectImageShown, pastePng, pngBuffer } from './image'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'
import { expectPushed } from './synced'

let email: string

/**
 * Folder of note files: Apple-Notes-like HTML, Markdown with front matter, files to leave out, and one
 * image (`photo.png`, shown by `loose.md`). The images of the two other notes are missing on purpose.
 */
const fixtures = fileURLToPath(new URL('./fixtures/import', import.meta.url))

/**
 * Import of Markdown and HTML files (SPEC §8.8), read in the browser and
 * written to the local database. One account for the file; each test
 * imports under its own uniquely named notebook and only asserts on it.
 */
test.beforeAll(async ({ browser }) => {
  // Written here: the repository ignores `.DS_Store` files.
  await writeFile(join(fixtures, '.DS_Store'), 'x')
  const page = await browser.newPage()
  email = await signUp(page, 'import')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
})

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const tree = (page: Page) => page.getByTestId('notebook-tree')
const panel = (page: Page) => page.getByTestId('note-panel')
const report = (page: Page) => page.getByTestId('import-report')
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const attachedImage = (page: Page) => preview(page).locator('img[data-attachment-id]')
const unique = () => String(Date.now()).slice(-6)

async function createNotebook(page: Page, name: string): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

/** Opens the settings with `target` chosen as the notebook to import into. */
async function openImport(page: Page, target: string): Promise<void> {
  await openSettingsTab(page, 'Notes')
  await page.getByLabel('Import into').selectOption({ label: target })
}

async function importFixtureFolder(page: Page, target: string): Promise<void> {
  await openImport(page, target)
  await page.getByTestId('import-folder-input').setInputFiles(fixtures)
  await expect(report(page)).toContainText('Import complete')
}

async function backToNotes(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(tree(page)).toBeVisible()
}

/** Shows the sub-notebooks of `name` when they are folded. */
async function expand(page: Page, name: string): Promise<void> {
  await expect(
    tree(page).getByRole('button', { name: new RegExp(`^(Expand|Collapse) ${name}$`) })
  ).toBeVisible()
  const folded = tree(page).getByRole('button', { name: `Expand ${name}`, exact: true })
  if (await folded.isVisible()) await folded.click()
}

/** Row of a notebook in the tree: its name followed by its number of notes. */
const notebookRow = (page: Page, name: string) =>
  tree(page).getByRole('button', { name: new RegExp(`^${name} `) })

async function unzipDownload(download: Download): Promise<Record<string, string>> {
  const entries = unzipSync(new Uint8Array(await readFile(await download.path())))
  return Object.fromEntries(Object.entries(entries).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

test('import a folder: sub-folders become nested notebooks, kept after a reload', async ({ page }) => {
  const target = `Import ${unique()}`
  await createNotebook(page, target)

  await importFixtureFolder(page, target)

  await expect(page.getByTestId('import-report-notes')).toHaveText('3 notes imported')
  await expect(page.getByTestId('import-report-notebooks')).toHaveText('3 notebooks created')
  await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
  await page.getByTestId('import-report-image-failures').click()
  await expect(page.getByTestId('import-report-image-failures')).toHaveText('2 images not imported')
  await expect(report(page)).toContainText(
    'import/Travail/Projets/roadmap.md, images/schema.png: image not found in the chosen files'
  )
  await page.getByTestId('import-report-skipped').click()
  await expect(report(page)).toContainText('budget.pdf: unsupported format')
  await expect(report(page)).not.toContainText('.DS_Store')

  await backToNotes(page)
  await expand(page, target)
  await notebookRow(page, 'Recettes').click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Tarte aux pommes' }).click()
  const content = panel(page).getByRole('textbox', { name: 'Content' })
  await expect(content).toContainText('3 pommes')
  await expect(content).toContainText('| 180 °C | 30 min |')
  await expect(content).toContainText('<!-- image: Tarte aux pommes.assets/image-1.png -->')
  await expectPushed(page)

  await page.reload()
  await expand(page, target)
  await expand(page, 'Travail')
  await notebookRow(page, 'Projets').click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Feuille de route' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Content' })).toContainText("Livrer l'import")
  await expect(panel(page).getByTestId('note-tags')).toContainText('#import-plan')
  await notebookRow(page, target).click()
  await expect(page.getByTestId('note-list').getByRole('button', { name: 'Note volante' })).toBeVisible()
})

test('import a folder with an image next to a note: shown in the note, uploaded, kept after a reload', async ({
  page,
}) => {
  const target = `Images ${unique()}`
  await createNotebook(page, target)

  await importFixtureFolder(page, target)

  await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
  await backToNotes(page)
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Note volante' }).click()
  await expect(content(page)).toContainText('![Photo](attachment:')
  await expect(content(page)).not.toContainText('<!-- image: photo.png -->')
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+e')
  await expectImageShown(attachedImage(page))
  const id = (await attachedImage(page).getAttribute('data-attachment-id')) ?? ''
  await expect.poll(() => attachmentStatus(page, id), { timeout: 60_000 }).toBe(200)

  await page.reload()
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Note volante' }).click()
  await expectImageShown(attachedImage(page))
})

/** A copy of the fixture folder where the image of « Tarte aux pommes » exists. */
async function folderWithPieImage(): Promise<{ folder: string; remove: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), 'import-images-'))
  const folder = join(root, 'import')
  await cp(fixtures, folder, { recursive: true })
  const assets = join(folder, 'Recettes', 'Tarte aux pommes.assets')
  await mkdir(assets)
  await writeFile(join(assets, 'image-1.png'), pngBuffer)
  return { folder, remove: () => rm(root, { recursive: true, force: true }) }
}

/** Drops real files or folders of the disk, read by the browser as entries (Chromium only). */
async function dropOnDisk(page: Page, target: Locator, files: string[]): Promise<void> {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('Nothing to drop on')
  const client = await page.context().newCDPSession(page)
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const data = { items: [], files, dragOperationsMask: 1 }
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await client.send('Input.dispatchDragEvent', { type, ...point, data })
  }
  await client.detach()
}

test('drop a folder on the import: read like a picked one, kept after a reload', async ({ page }) => {
  const target = `Dropped ${unique()}`
  await createNotebook(page, target)
  await openImport(page, target)

  await dropOnDisk(page, page.getByTestId('import-drop-zone'), [fixtures])

  await expect(page.getByTestId('import-report-notes')).toHaveText('3 notes imported')
  await expect(page.getByTestId('import-report-notebooks')).toHaveText('3 notebooks created')
  await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
  await page.getByTestId('import-report-skipped').click()
  await expect(report(page)).toContainText('import/budget.pdf: unsupported format')

  await backToNotes(page)
  await expectPushed(page)
  await page.reload()
  await expand(page, target)
  await expand(page, 'Travail')
  await notebookRow(page, 'Projets').click()
  await expect(page.getByTestId('note-list').getByRole('button', { name: 'Feuille de route' })).toBeVisible()
})

test('files dropped beside the import zone do not replace the app', async ({ page }) => {
  await openSettingsTab(page, 'Notes')
  const address = page.url()

  await dropOnDisk(page, page.getByRole('heading', { name: 'Import', exact: true }), [
    join(fixtures, 'loose.md'),
  ])

  await expect(page.getByTestId('import-drop-zone')).toBeVisible()
  expect(page.url()).toBe(address)
  await expect(report(page)).toBeHidden()
})

test('re-attach images to notes already imported, from the folder picked again', async ({ page }) => {
  const target = `Reattach ${unique()}`
  await createNotebook(page, target)
  await importFixtureFolder(page, target)
  const { folder, remove } = await folderWithPieImage()

  try {
    await page.getByTestId('import-reattach-input').setInputFiles(folder)
    await expect(report(page)).toContainText('Re-attachment complete')
    await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
    await expect(page.getByTestId('import-report-image-failures')).toHaveText('1 image not imported')
    await expect(page.getByTestId('import-report-notes')).toHaveCount(0)

    // A second run finds nothing more to attach.
    await report(page).getByRole('button', { name: 'Dismiss' }).click()
    await page.getByTestId('import-reattach-input').setInputFiles(folder)
    await expect(report(page)).toContainText('Re-attachment complete')
    await expect(page.getByTestId('import-report-images')).toHaveCount(0)
  } finally {
    await remove()
  }

  await backToNotes(page)
  await expand(page, target)
  await notebookRow(page, 'Recettes').click()
  await expect(page.getByTestId('note-list').getByRole('button', { name: 'Tarte aux pommes' })).toHaveCount(1)
  await page.getByTestId('note-list').getByRole('button', { name: 'Tarte aux pommes' }).click()
  await expect(content(page)).toContainText('![image-1](attachment:')
  await expect(content(page)).not.toContainText('<!-- image:')
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+e')
  await expectImageShown(attachedImage(page))

  await page.reload()
  await expand(page, target)
  await notebookRow(page, 'Recettes').click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Tarte aux pommes' }).click()
  await expectImageShown(attachedImage(page))
})

test('an imported note keeps the images written in a code block, a shorter fence inside included', async ({
  page,
}) => {
  const target = `Fences ${unique()}`
  const code = ['````md', '```', '![sample](sample.png)', '```', '````']
  const markdown = ['# Fences', '', ...code, '', '![real](missing.png)'].join('\n')
  await createNotebook(page, target)
  await openImport(page, target)

  await page
    .getByTestId('import-files-input')
    .setInputFiles({ name: 'fences.md', mimeType: 'text/markdown', buffer: Buffer.from(markdown) })

  await expect(page.getByTestId('import-report-image-failures')).toHaveText('1 image not imported')
  await backToNotes(page)
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Fences' }).click()
  const lines = content(page).locator('.cm-line').filter({ hasText: /png/ })
  await expect(lines).toHaveText(['![sample](sample.png)', '<!-- image: missing.png alt="real" -->'])
  await expectPushed(page)

  await page.reload()
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Fences' }).click()
  await expect(lines).toHaveText(['![sample](sample.png)', '<!-- image: missing.png alt="real" -->'])
})

test('imported notes keep the dates written in their files', async ({ page }) => {
  const target = `Dates ${unique()}`
  await createNotebook(page, target)
  await importFixtureFolder(page, target)

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export everything' }).click(),
  ])

  const files = await unzipDownload(download)
  const roadmap = files[`${target}/Travail/Projets/Feuille de route.md`] ?? ''
  expect(roadmap).toContain('created_at: "2022-03-04T05:06:07.000Z"')
  expect(roadmap).toContain('updated_at: "2022-04-05T06:07:08.000Z"')
  expect(roadmap).toContain('status: active')
  const pie = files[`${target}/Recettes/Tarte aux pommes.md`] ?? ''
  expect(pie).toContain('created_at: "2023-09-14T08:15:00.000Z"')
})

test('import the ZIP of an exported notebook under another notebook', async ({ page }) => {
  const id = unique()
  const source = `Source ${id}`
  const target = `Copy ${id}`
  await createNotebook(page, source)
  await importFixtureFolder(page, source)
  await backToNotes(page)
  await createNotebook(page, target)
  await sidebar(page)
    .getByRole('button', { name: `Actions for ${source}` })
    .click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export as Markdown (ZIP)' }).click(),
  ])

  await openImport(page, target)
  await page.getByTestId('import-files-input').setInputFiles({
    name: 'export.zip',
    mimeType: 'application/zip',
    buffer: await readFile(await download.path()),
  })

  await expect(page.getByTestId('import-report-notes')).toHaveText('3 notes imported')
  await backToNotes(page)
  await page.reload()
  await expand(page, target)
  await expect(notebookRow(page, source)).toHaveCount(2)
  await openSettingsTab(page, 'Notes')
  const nested = `${target} / ${source} / Travail / Projets`
  await expect(page.getByLabel('Import into').locator('option', { hasText: nested })).toHaveCount(1)
})

test('an exported notebook carries its images, and brings them back when imported', async ({ page }) => {
  const id = unique()
  const source = `Photos ${id}`
  const target = `Album ${id}`
  await createNotebook(page, source)
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Beach')
  await pastePng(content(page), 'my holiday.png')
  await expect(content(page)).toContainText('](attachment:')
  const original = /attachment:([0-9a-f-]{36})/.exec((await content(page).textContent()) ?? '')?.[1] ?? ''
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await createNotebook(page, target)
  await sidebar(page)
    .getByRole('button', { name: `Actions for ${source}` })
    .click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export as Markdown (ZIP)' }).click(),
  ])

  const files = unzipSync(new Uint8Array(await readFile(await download.path())))
  const image = `attachments/${original}/my holiday.webp`
  expect(strFromU8(files[`${source}/Beach.md`] ?? new Uint8Array())).toContain(`](../${encodeURI(image)})`)
  expect(files[image]?.length).toBeGreaterThan(0)
  await expect(page.getByTestId('export-missing-images')).toHaveCount(0)

  await openImport(page, target)
  await page.getByTestId('import-files-input').setInputFiles({
    name: 'export.zip',
    mimeType: 'application/zip',
    buffer: await readFile(await download.path()),
  })
  await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
  await backToNotes(page)
  await page.reload()
  await expand(page, target)
  await expect(notebookRow(page, source)).toHaveCount(2)
  // The imported copy, not the notebook exported.
  await tree(page)
    .locator('[role="treeitem"][aria-level="2"]')
    .getByRole('button', { name: new RegExp(`^${source} `) })
    .click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Beach' }).click()
  await expect(content(page)).toContainText('](attachment:')
  await expect(content(page)).not.toContainText(original)
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+e')
  await expectImageShown(attachedImage(page))
})

/** Makes the browser say which system it runs on, whatever the machine running the tests. */
async function pretendPlatform(page: Page, platform: string): Promise<void> {
  await page.addInitScript((name) => {
    Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: name }) })
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 })
  }, platform)
  await page.reload()
}

/** A photo as a camera writes it (JPEG, 12 megapixels), encoded by the browser. */
async function cameraPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 4000
    canvas.height = 3000
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas')
    const sky = context.createLinearGradient(0, 0, 4000, 3000)
    sky.addColorStop(0, 'navy')
    sky.addColorStop(1, 'orange')
    context.fillStyle = sky
    context.fillRect(0, 0, 4000, 3000)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1] ?? ''
  })
  return Buffer.from(base64, 'base64')
}

test('an imported photo keeps its alt text, and an image of the same name in a folder above is not taken', async ({
  page,
}) => {
  const target = `Alt ${unique()}`
  await createNotebook(page, target)
  await openImport(page, target)
  const markdown = '![Sunset over the bay](img/sunset.jpg)\n\n![My cat](cat.png)'
  const zip = zipSync({
    'Bay.md': strToU8(markdown),
    'img/sunset.jpg': new Uint8Array(await cameraPhoto(page)),
    'Below/Cat.md': strToU8('![My cat](cat.png)'),
    'cat.png': new Uint8Array(pngBuffer),
  })

  await page
    .getByTestId('import-files-input')
    .setInputFiles({ name: 'photos.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })

  await expect(page.getByTestId('import-report-images')).toHaveText('2 images imported')
  await expect(page.getByTestId('import-report-image-failures')).toHaveText('1 image not imported')
  await backToNotes(page)
  await page.reload()
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Bay' }).click()
  await expect(content(page)).toContainText('![Sunset over the bay](attachment:')
  await expect(content(page)).toContainText('![My cat](attachment:')
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+e')
  const photo = preview(page).getByAltText('Sunset over the bay')
  await expectImageShown(photo)
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]))
    .toEqual([1600, 1200])
})

test('an archive whose notes kept their attachment references brings its images back', async ({ page }) => {
  const target = `Archive ${unique()}`
  const id = '01a2c4c1-b368-70f8-8000-0123456789ab'
  await createNotebook(page, target)
  await openImport(page, target)
  const zip = zipSync({
    'Harbour.md': strToU8(`![The harbour](attachment:${id})`),
    [`attachments/${id}/harbour.png`]: new Uint8Array(pngBuffer),
  })

  await page
    .getByTestId('import-files-input')
    .setInputFiles({ name: 'account.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })

  await expect(page.getByTestId('import-report-images')).toHaveText('1 image imported')
  await backToNotes(page)
  await page.reload()
  await notebookRow(page, target).click()
  await page.getByTestId('note-list').getByRole('button', { name: 'Harbour' }).click()
  await expect(content(page)).toContainText('![The harbour](attachment:')
  await expect(content(page)).not.toContainText(id)
  await content(page).click()
  await page.keyboard.press('ControlOrMeta+e')
  await expectImageShown(attachedImage(page))
})

test('the Apple Notes guide is not offered away from a Mac', async ({ page }) => {
  await pretendPlatform(page, 'Linux')
  await openSettingsTab(page, 'Notes')

  await expect(page.getByTestId('import-files')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import from Apple Notes' })).toHaveCount(0)
})

test('on a Mac, the Apple Notes guide gives the script, the command and the folder picker', async ({
  page,
}) => {
  const target = `Apple ${unique()}`
  await createNotebook(page, target)
  await pretendPlatform(page, 'macOS')
  await openImport(page, target)

  await page.getByRole('button', { name: 'Import from Apple Notes' }).click()
  const guide = page.getByRole('dialog', { name: 'Import from Apple Notes' })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    guide.getByRole('button', { name: 'Download the script' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('export-apple-notes.js')
  expect(await readFile(await download.path(), 'utf8')).toContain("Application('Notes')")
  await expect(guide).toContainText(
    'osascript -l JavaScript ~/Downloads/export-apple-notes.js ~/Desktop/notes-export'
  )

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    guide.getByRole('button', { name: 'Choose the exported folder' }).click(),
  ])
  await chooser.setFiles(fixtures)

  await expect(guide).toBeHidden()
  await expect(page.getByTestId('import-report-notes')).toHaveText('3 notes imported')
  await backToNotes(page)
  await page.reload()
  await expand(page, target)
  await expect(notebookRow(page, 'Recettes')).toBeVisible()
})
