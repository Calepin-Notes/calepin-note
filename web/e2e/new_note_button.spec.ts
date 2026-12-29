import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'
import { openDisplayOptions } from './settings'

/** "New note" is a filled button with its name, and the editor's rare choices are in its menu (issue #313). */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'new-note-button')
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const newNote = (page: Page) => page.getByRole('button', { name: 'New note', exact: true })
const arrow = (page: Page) => page.getByRole('button', { name: 'Create from a template' })

async function box(locator: Locator) {
  const found = await locator.boundingBox()
  if (!found) throw new Error('not on screen')
  return found
}

async function open(page: Page): Promise<void> {
  await signIn(page, email, { goto: true })
  await expect(newNote(page)).toBeVisible()
}

for (const screen of [
  { name: '1280×800', use: { viewport: { width: 1280, height: 800 } } },
  { name: 'a tablet in portrait', use: { viewport: { width: 834, height: 1194 }, hasTouch: true } },
]) {
  test.describe(`on ${screen.name}`, () => {
    test.use(screen.use)

    test('New note shows its name on the fill of a primary button, its arrow against it', async ({
      page,
    }) => {
      await open(page)

      await expect(newNote(page)).toHaveText('New note')
      const fill = await newNote(page).evaluate((node) => getComputedStyle(node).backgroundColor)
      expect(fill).not.toBe('rgba(0, 0, 0, 0)')
      await expect(arrow(page)).toHaveCSS('background-color', fill)
      const [button, menu] = [await box(newNote(page)), await box(arrow(page))]
      expect(menu.y).toBe(button.y)
      expect(menu.height).toBe(button.height)
      expect(menu.x - (button.x + button.width)).toBeLessThanOrEqual(1)

      await newNote(page).click()
      await expect(panel(page).getByRole('textbox', { name: 'Title' })).toBeFocused()
      await arrow(page).click()
      await expect(page.getByRole('menuitem', { name: 'From the gallery…' })).toBeVisible()
    })

    test('New note stays in its column when the list is as narrow as it gets', async ({ page }) => {
      await open(page)
      const separator = page.getByRole('separator', { name: 'Resize note list' })
      await separator.focus()
      for (let step = 0; step < 40; step++) await page.keyboard.press('ArrowLeft')
      const column = await box(page.getByTestId('list-column'))

      const menu = await box(arrow(page))

      expect(menu.x + menu.width).toBeLessThanOrEqual(column.x + column.width)
      expect((await box(newNote(page))).x).toBeGreaterThanOrEqual(column.x)
    })
  })
}

test('the display options are in the actions menu, and a change is kept after a reload', async ({ page }) => {
  await open(page)
  await newNote(page).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Numbered')
  await panel(page).getByRole('textbox', { name: 'Content' }).fill('First line')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await expect(page.getByRole('button', { name: 'Display options' })).toBeHidden()

  await openDisplayOptions(page)
  const dialog = page.getByRole('dialog', { name: 'Display options' })
  await dialog.getByLabel('Line numbers').check()
  await dialog.getByRole('button', { name: 'Close' }).click()

  await expect(dialog).toBeHidden()
  await expect(panel(page).locator('.cm-lineNumbers')).toBeVisible()
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Numbered' }).click()
  await expect(panel(page).locator('.cm-lineNumbers')).toBeVisible()
})
