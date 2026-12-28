import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

/** The title, the fields and the text of a note share one left edge (issue #307). */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'alignment')
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const title = (page: Page) => panel(page).getByRole('textbox', { name: 'Title' })
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const written = (page: Page) => content(page).getByText('First line')
const read = (page: Page) => panel(page).getByTestId('note-preview').getByText('First line')

/** Left edge of the first character of a text, wherever its box starts. */
async function textLeft(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode()
    if (!text) return Number.NaN
    const range = document.createRange()
    range.setStart(text, 0)
    range.setEnd(text, 1)
    return range.getBoundingClientRect().left
  })
}

const left = async (locator: Locator) => (await locator.boundingBox())?.x ?? Number.NaN
const width = async (locator: Locator) => (await locator.boundingBox())?.width ?? Number.NaN

/** Distance between a text and the title, in whole pixels. */
const offset = async (page: Page, text: Locator) =>
  Math.abs(Math.round((await textLeft(text)) - (await left(title(page)))))

/** Long enough to scroll: a scrollbar must not shift the text. */
const body = `First line\n${'\nAnother line\n'.repeat(60)}`

async function writeNote(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await title(page).fill('Aligned')
  await content(page).click()
  await page.keyboard.insertText(body)
  await page.keyboard.press('ControlOrMeta+Home')
}

/** Signs in and waits for the library: a note is created in the Inbox. */
async function open(page: Page): Promise<void> {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test.describe(`on a ${viewport.width} px wide screen`, () => {
    test.use({ viewport })

    test('title, fields and text start on the same edge in every mode', async ({ page }) => {
      await open(page)
      await writeNote(page)

      await expect.poll(() => offset(page, written(page))).toBe(0)
      const edge = await left(title(page))
      const notebook = panel(page).getByRole('button', { name: /^Notebook/ })
      const status = panel(page).getByRole('combobox', { name: 'Status' })
      expect(await left(notebook)).toBe(edge)
      expect(await left(panel(page).getByRole('combobox', { name: 'Tags' }))).toBe(edge)
      expect(await width(notebook)).toBeLessThanOrEqual(224)
      expect(await width(status)).toBeLessThanOrEqual(224)

      await page.getByRole('button', { name: 'Preview only' }).click()
      await expect.poll(() => offset(page, read(page))).toBe(0)
      expect(await left(title(page))).toBe(edge)

      await page.getByRole('button', { name: 'Side by side' }).click()
      await expect.poll(() => offset(page, written(page))).toBe(0)
    })
  })
}

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test('line numbers stand in the margin and leave the text on its edge, kept after a reload', async ({
    page,
  }) => {
    await open(page)
    await writeNote(page)
    await page.getByRole('button', { name: 'Display options' }).click()

    await page.getByLabel('Line numbers').check()

    await expect(panel(page).locator('.cm-lineNumbers')).toBeVisible()
    await expect.poll(() => offset(page, written(page))).toBe(0)
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await page.reload()
    await page.getByTestId('note-list').getByRole('button', { name: 'Aligned' }).first().click()

    await expect(panel(page).locator('.cm-lineNumbers')).toBeVisible()
    await expect.poll(() => offset(page, written(page))).toBe(0)
  })

  test('the full width option takes the title and the text to the edge of the column', async ({ page }) => {
    await open(page)
    await writeNote(page)
    await page.getByRole('button', { name: 'Display options' }).click()

    await page.getByLabel('Reading width').selectOption('full')

    await expect.poll(() => offset(page, written(page))).toBe(0)
    expect(await left(title(page))).toBe(await left(panel(page)))
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the title, the fields and the text keep the whole width of the screen', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').click()
    await writeNote(page)
    await panel(page)
      .getByRole('button', { name: /^Details/ })
      .click()

    await expect.poll(() => width(content(page))).toBe(366)
    expect(await width(title(page))).toBe(366)
    expect(await width(panel(page).getByRole('button', { name: /^Notebook/ }))).toBe(179)
    expect(await width(panel(page).getByRole('combobox', { name: 'Status' }))).toBe(179)
  })
})
