import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { nativeCalls, playNativeSide } from './desktop_app'
import { signUp } from './session'

/**
 * Windows of the desktop app (issue #339): between 600 and 1000px, two
 * columns, the list (or the sidebar in its place) beside the note; the
 * presentation and the note's own window are in the note's menu.
 */
const sidebar = (page: Page) => page.getByTestId('sidebar-column')
const list = (page: Page) => page.getByTestId('list-column')
const editor = (page: Page) => page.getByTestId('editor-column')

const widthOf = async (column: ReturnType<typeof list>) => (await column.boundingBox())?.width ?? 0

async function writeNote(page: Page, title: string): Promise<void> {
  await list(page).getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(title)
  await expect(page.locator('[data-saved="true"]')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await playNativeSide(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await signUp(page, 'desktop-window')
})

for (const width of [600, 700, 999]) {
  test(`at ${width}px, the list and the note are side by side, the sidebar one click away`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 })
    await writeNote(page, 'Two columns')
    await page.reload()

    await expect(list(page).getByText('Two columns')).toBeVisible()
    await expect(editor(page)).toBeVisible()
    await expect(sidebar(page)).toBeHidden()
    expect(await widthOf(editor(page))).toBeGreaterThanOrEqual(330)
    // Nothing leaves the window.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(await violations(page)).toEqual([])

    await page.getByRole('button', { name: 'Show sidebar' }).press('Enter')

    await expect(sidebar(page)).toBeFocused()
    await expect(list(page)).toBeHidden()
    await expect(editor(page)).toBeVisible()
    expect(await violations(page)).toEqual([])

    // The view chosen there brings its list back.
    await sidebar(page).getByTestId('notebook-tree').getByText('Inbox').click()
    await expect(list(page).getByText('Two columns')).toBeVisible()
    await expect(sidebar(page)).toBeHidden()
    await expect(list(page)).toBeFocused()
  })
}

test('the sidebar closes without choosing a view, and a wider window gets its three columns back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 700 })
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await expect(sidebar(page)).toBeVisible()

  await page.getByRole('button', { name: 'Show note list' }).click()
  await expect(list(page)).toBeVisible()
  await expect(sidebar(page)).toBeHidden()

  await page.setViewportSize({ width: 1000, height: 700 })
  for (const column of [sidebar(page), list(page), editor(page)]) await expect(column).toBeVisible()
})

test('under 600px, one column at a time, as on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 599, height: 700 })

  await expect(sidebar(page)).toBeVisible()
  await expect(list(page)).toBeHidden()
  await expect(editor(page)).toBeHidden()
})

test("the note's menu presents it, or opens it in its own window", async ({ page }) => {
  await writeNote(page, 'To present')
  await editor(page).locator('.cm-content').click()
  await page.keyboard.type('# First slide')
  const choose = async (name: string) => {
    await editor(page)
      .getByRole('button', { name: /^Note actions/ })
      .click()
    await page.getByRole('menuitem', { name, exact: true }).click()
  }

  await choose('Open in a window')
  await expect.poll(() => nativeCalls(page, 'open_note_window')).toEqual([{ noteId: expect.any(String) }])

  await choose('Present')
  await expect(page).toHaveURL(/\/present\//)
  // Presented with the last words typed.
  await expect(
    page.getByTestId('presentation-slide').getByRole('heading', { name: 'First slide' })
  ).toBeVisible()
})
