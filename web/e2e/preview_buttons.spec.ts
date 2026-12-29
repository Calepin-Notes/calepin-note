import { expect, test, type Page } from '@playwright/test'
import { openDisplayOptions } from './settings'
import { seedNotes } from './seed'
import { signIn, signUp } from './session'

/** The preview's floating search button never covers the buttons of a block (issue #383). */
let email: string

const code = (name: string) => `\`\`\`ts title="${name}.ts"\nconst ${name} = 1\n\`\`\`\n`
const filler = 'Some text to scroll.\n\n'.repeat(40)
const notes = [
  { title: 'Code first', body: `${code('first')}\n${filler}${code('second')}\n${filler}` },
  { title: 'Diagram first', body: `\`\`\`mermaid\ngraph TD; A-->B\n\`\`\`\n\n${filler}` },
]

/** One account for the file (registration is rate limited), signed up on a desktop-sized page. */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    isMobile: false,
    hasTouch: false,
  })
  email = await signUp(page, 'preview-buttons')
  const updatedAt = new Date().toISOString()
  await seedNotes(
    page,
    'Projects',
    notes.map((note) => ({ ...note, updatedAt }))
  )
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const searchButton = (page: Page) => preview(page).getByRole('button', { name: 'Find in preview' })
const copyButtons = (page: Page) => preview(page).getByRole('button', { name: 'Copy the code' })

async function openNote(page: Page, title: string): Promise<void> {
  await signIn(page, email, { goto: true })
  await page.getByTestId('notebook-tree').getByText('Projects').click()
  await page.getByTestId('note-list').getByRole('button', { name: title }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(title)
}

/** Pixels between the search button and the nearest button of the blocks (negative: one covers the other). */
async function gap(page: Page): Promise<number> {
  const search = await searchButton(page).boundingBox()
  const boxes = await preview(page)
    .locator('.preview-button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON() as DOMRect))
  if (!search || boxes.length === 0) return Number.NaN
  return Math.min(
    ...boxes.map((box) =>
      Math.max(
        search.x - (box.x + box.width),
        box.x - (search.x + search.width),
        box.y - (search.y + search.height),
        search.y - (box.y + box.height)
      )
    )
  )
}

test.describe('on a narrow pane', () => {
  /** The notebooks are on screen from a wider window only: the note is opened there first. */
  async function openNarrow(page: Page, title: string): Promise<void> {
    await openNote(page, title)
    await page.setViewportSize({ width: 1000, height: 720 })
  }

  test('the first block is copied with a click, and the search still opens', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await openNarrow(page, 'Code first')
    await page.getByRole('button', { name: 'Preview only' }).click()

    await expect(copyButtons(page)).toHaveCount(2)
    await expect.poll(() => gap(page)).toBeGreaterThanOrEqual(0)
    await copyButtons(page).first().click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('const first = 1')
    await searchButton(page).click()
    await expect(preview(page).getByTestId('preview-search')).toBeVisible()
  })

  test('a block scrolled up to the search button keeps its own button free', async ({ page }) => {
    await openNarrow(page, 'Code first')
    await page.getByRole('button', { name: 'Preview only' }).click()
    await expect(copyButtons(page)).toHaveCount(2)

    // Again after each render: the colors of the code arrive after its text.
    await expect
      .poll(() =>
        copyButtons(page)
          .last()
          .evaluate((button) => {
            button.closest('figure')?.scrollIntoView({ block: 'start' })
            return button.getBoundingClientRect().y
          })
      )
      .toBeLessThan(300)
    expect(await gap(page)).toBeGreaterThanOrEqual(0)
  })

  test('the buttons of a diagram stay free, side by side with the editor too', async ({ page }) => {
    await openNarrow(page, 'Diagram first')
    for (const mode of ['Preview only', 'Side by side']) {
      await page.getByRole('button', { name: mode }).click()
      await expect(searchButton(page)).toBeVisible()
      await expect.poll(() => gap(page), mode).toBeGreaterThanOrEqual(0)
    }
  })
})

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1600, height: 900 } })

  test('a note over the whole width keeps the two buttons apart', async ({ page }) => {
    await openNote(page, 'Code first')
    await page.getByRole('button', { name: 'Preview only' }).click()
    await expect.poll(() => gap(page)).toBeGreaterThanOrEqual(0)
    await openDisplayOptions(page)
    await page.getByLabel('Reading width').selectOption('full')
    await page.keyboard.press('Escape')
    await expect.poll(() => gap(page)).toBeGreaterThanOrEqual(0)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('both buttons keep their whole touch target', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await openNote(page, 'Code first')
    await panel(page).getByRole('button', { name: 'Preview', exact: true }).tap()
    await expect.poll(() => gap(page)).toBeGreaterThanOrEqual(0)
    await copyButtons(page).first().tap()
    await expect(copyButtons(page).first()).toHaveAttribute('data-copied', 'true')
  })
})
