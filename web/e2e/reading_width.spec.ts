import { expect, test, type Locator, type Page } from '@playwright/test'
import { charactersPerLine } from './text_lines'
import { signIn, signUp } from './session'
import { openDisplayOptions } from './settings'

/** Length of the lines of a note (issue #306): about 80 characters, whatever the screen. */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'reading')
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const width = async (locator: Locator) => (await locator.boundingBox())?.width ?? 0

const paragraph =
  'Comfortable reading sits between sixty and eighty characters on a line, and a note is mostly read again after it was written, so the text keeps that measure whatever the screen. '
/**
 * A 14px JetBrains Mono character is 8.4px wide, or 8px where the browser rounds
 * it to whole pixels (Linux, as in CI): 80 characters a line become 84, 60 become 63.
 */
const editorLimits = { medium: 84, narrow: 63 }
const body = `${paragraph.repeat(4)}\n\n\`\`\`ts\nconst answer = 42\n\`\`\`\n`

/** Signs in and waits for the library: a note is created in the Inbox. */
async function open(page: Page): Promise<void> {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
}

async function writeNote(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Long lines')
  await content(page).click()
  await page.keyboard.insertText(body)
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test.describe(`on a ${viewport.width} px wide screen`, () => {
    test.use({ viewport })

    test('a line holds about 80 characters in the editor and in the preview', async ({ page }) => {
      await open(page)
      await writeNote(page)

      const written = content(page).locator('.cm-line').first()
      await expect.poll(() => charactersPerLine(written)).toBeGreaterThan(70)
      await expect.poll(() => charactersPerLine(written)).toBeLessThanOrEqual(editorLimits.medium)

      await page.getByRole('button', { name: 'Preview only' }).click()
      const text = preview(page).locator('p').first()
      await expect.poll(() => charactersPerLine(text)).toBeGreaterThan(70)
      await expect.poll(() => charactersPerLine(text)).toBeLessThanOrEqual(88)
      // Code keeps the whole column, wider than the text.
      await expect.poll(() => width(preview(page).locator('.code-block'))).toBeGreaterThan(await width(text))
    })
  })
}

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test('the reading width option narrows or frees the lines, kept after a reload', async ({ page }) => {
    await open(page)
    await writeNote(page)
    const line = content(page).locator('.cm-line').first()
    await openDisplayOptions(page)

    await page.getByLabel('Reading width').selectOption('narrow')
    await expect.poll(() => charactersPerLine(line)).toBeLessThanOrEqual(editorLimits.narrow)

    await page.getByLabel('Reading width').selectOption('full')
    await expect.poll(() => charactersPerLine(line)).toBeGreaterThan(120)
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await page.reload()
    await page.getByTestId('note-list').getByRole('button', { name: 'Long lines' }).first().click()

    await expect.poll(() => charactersPerLine(line)).toBeGreaterThan(120)
  })
})

test.describe('outside the editor', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test('the public page of a note keeps its own width', async ({ page }) => {
    await open(page)
    await writeNote(page)
    await panel(page).getByRole('button', { name: 'Note actions' }).click()
    await page.getByRole('menuitem', { name: 'Share…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Share this note' })
    await dialog.getByRole('button', { name: 'Create public link' }).click()
    const url = await dialog.getByTestId('copyable-value').textContent()

    await page.goto(url ?? '')

    const text = page.getByTestId('shared-note-body').locator('p').first()
    // max-w-3xl, less the page's padding.
    await expect.poll(() => width(text)).toBe(736)
  })

  test('a slide of the presentation keeps its own width', async ({ page }) => {
    await open(page)
    await page.goto('/note-window')
    await expect(page).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
    await content(page).click()
    await page.keyboard.insertText(body)
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')

    await page.goto(`/present/${page.url().split('/').pop()}`)

    const text = page.getByTestId('presentation-slide').locator('p').first()
    await expect.poll(() => width(text)).toBe(1024)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the text keeps the whole width of the screen', async ({ page }) => {
    await open(page)
    await page.getByTestId('notebook-tree').getByText('Inbox').click()
    await writeNote(page)

    await expect.poll(() => width(content(page))).toBe(366)
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    const text = preview(page).locator('p').first()
    await expect.poll(() => width(text)).toBe(366)
  })
})
