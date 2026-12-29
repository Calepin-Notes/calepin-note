import { expect, test, type Page } from '@playwright/test'
import { drawnContrast, settledColors } from './contrast'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/** The name and the shortcut of an icon button, on hover and on keyboard focus (issue #326). */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'tooltip')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await expect(page.getByTestId('editor-header')).toBeVisible()
})

const button = (page: Page, name: string) =>
  page.getByTestId('editor-header').getByRole('button', { name, exact: true })
const tooltip = (page: Page) => page.getByTestId('tooltip')

test('shows under the button the pointer rests on, in the colors of the theme', async ({ page }) => {
  await button(page, 'Preview only').hover()

  await expect(tooltip(page)).toHaveText(/Preview only\s*(Ctrl\+|⌘)E/)
  await settledColors(page)
  expect(await drawnContrast(tooltip(page), { property: 'color' })).toBeGreaterThanOrEqual(4.5)
  const [anchor, bubble] = [
    await button(page, 'Preview only').boundingBox(),
    await tooltip(page).boundingBox(),
  ]
  expect(bubble?.y).toBeGreaterThanOrEqual((anchor?.y ?? 0) + (anchor?.height ?? 0))
  expect((bubble?.x ?? 0) + (bubble?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)

  await page.getByRole('textbox', { name: 'Title' }).hover()
  await expect(tooltip(page)).toHaveCount(0)
})

test('names a disabled button too', async ({ page }) => {
  await expect(button(page, 'Next note')).toBeDisabled()

  await button(page, 'Next note').hover({ force: true })

  await expect(tooltip(page)).toContainText('Next note')
})

test('shows at the keyboard, goes with Escape and when the button is used', async ({ page }) => {
  await button(page, 'Editor only').focus()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Preview only')).toBeFocused()
  await expect(tooltip(page)).toContainText('Preview only')

  await page.keyboard.press('Escape')
  await expect(tooltip(page)).toHaveCount(0)
  await expect(button(page, 'Preview only')).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(tooltip(page)).toContainText('Side by side')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Side by side')).toHaveAttribute('aria-pressed', 'true')
  await expect(tooltip(page)).toHaveCount(0)
})

test('shows the shortcut the user chose, kept after a reload', async ({ page }) => {
  await openSettingsTab(page, 'Shortcuts')
  const row = page.getByTestId('shortcuts-section').locator('[data-command="editor.togglePreview"]')
  await row.getByRole('button', { name: /^Change the shortcut/ }).click()
  await row.getByLabel('New shortcut').press('ControlOrMeta+Shift+y')
  await row.getByRole('button', { name: 'Save' }).click()
  await expect(row).toContainText('Custom')
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await page.reload()
  await page.getByTestId('note-item').first().click()

  await button(page, 'Preview only').hover()

  await expect(tooltip(page)).toHaveText(/Preview only\s*(Ctrl\+Shift\+|⌘⇧)Y/)
})
