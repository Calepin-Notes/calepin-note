import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { signUp } from './session'

/** Turning a list into another kind, from the preview and from the editor (issue #512). */

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const convertButtons = (page: Page) => preview(page).getByRole('button', { name: 'Convert the list' })
const menu = (page: Page) => page.getByRole('menu', { name: 'Convert the list to' })

const groceries = 'Monday\n\n- milk\n- bread\n  - rye\n\nTuesday\n\n- eggs\n- flour'

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
  await page.keyboard.insertText(body)
}

async function showPreview(page: Page): Promise<void> {
  await page.keyboard.press('ControlOrMeta+e')
  await expect(content(page)).toBeHidden()
}

/** Waits for the autosave, reloads and opens the note again. */
async function reopen(page: Page, title: string): Promise<void> {
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: title }).click()
}

test('turns one list of the preview into tasks, which can be checked and survive a reload', async ({
  page,
}) => {
  await signUp(page, 'lists-preview')
  await createNote(page, 'Groceries', groceries)
  await showPreview(page)
  await expect(convertButtons(page)).toHaveCount(2)

  await convertButtons(page).first().click()
  await expect(menu(page).getByRole('menuitemradio', { name: 'Bulleted list' })).toBeChecked()
  expect(await violations(page)).toEqual([])
  await menu(page).getByRole('menuitemradio', { name: 'Task list' }).click()

  await expect(menu(page)).toBeHidden()
  await expect(preview(page).getByRole('checkbox')).toHaveCount(3)
  await expect(convertButtons(page).first()).toBeFocused()
  await preview(page).getByRole('checkbox').nth(1).click()
  await expect(preview(page).getByRole('checkbox').nth(1)).toBeChecked()

  await reopen(page, 'Groceries')
  await expect(preview(page).getByRole('checkbox')).toHaveCount(3)
  await expect(preview(page).getByRole('checkbox').nth(1)).toBeChecked()
  await page.getByRole('button', { name: 'Editor only' }).click()
  await expect(content(page)).toContainText('- [x] bread')
  await expect(content(page)).toContainText('- eggs')
})

test('undoes a conversion made in the preview, and Escape leaves the list alone', async ({ page }) => {
  await signUp(page, 'lists-undo')
  await createNote(page, 'Undo', '- [x] milk\n- [ ] bread')
  await showPreview(page)

  await convertButtons(page).focus()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(convertButtons(page)).toBeFocused()

  await convertButtons(page).click()
  await menu(page).getByRole('menuitemradio', { name: 'Numbered list' }).click()
  await expect(preview(page).locator('ol > li')).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()

  await expect(preview(page).getByRole('checkbox')).toHaveCount(2)
  await reopen(page, 'Undo')
  await expect(preview(page).getByRole('checkbox').first()).toBeChecked()
})

test('in the editor, the palette converts the list of the cursor and the toolbar the selected lines', async ({
  page,
}) => {
  await signUp(page, 'lists-editor')
  await createNote(page, 'Editor', groceries)

  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('dialog', { name: 'Command palette' }).getByRole('combobox').fill('>Numbered list')
  await page.keyboard.press('Enter')
  await expect(content(page)).toContainText('1. eggs')
  await expect(content(page)).toContainText('2. flour')
  await expect(content(page)).toContainText('- milk')

  await expect(content(page)).toBeFocused()
  await page.keyboard.press('Shift+Home')
  await panel(page)
    .getByTestId('selection-toolbar')
    .getByRole('button', { name: 'Task', exact: true })
    .click()
  await expect(content(page)).toContainText('- [ ] flour')
  await expect(content(page)).toContainText('1. eggs')

  await reopen(page, 'Editor')
  await expect(content(page)).toContainText('- [ ] flour')
  await expect(content(page)).toContainText('1. eggs')
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the button is there without hovering, beside the text, and converts the list', async ({ page }) => {
    await signUp(page, 'lists-phone')
    const link = `https://example.test/${'long-path-'.repeat(12)}`
    await createNote(page, 'Pocket', `- [x] milk ${link}\n- bread`)
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await showPreview(page)

    const button = convertButtons(page)
    await expect(button).toBeVisible()
    const buttonBox = (await button.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
    expect(buttonBox.width).toBeGreaterThanOrEqual(44)
    expect(buttonBox.height).toBeGreaterThanOrEqual(44)
    // Each line of the text, not the box of the item: the text flows around the button.
    const covered = await preview(page)
      .locator('li')
      .evaluateAll((items, box) => {
        const lines = items.flatMap((item) => {
          const range = document.createRange()
          range.selectNodeContents(item)
          return [...range.getClientRects()]
        })
        return lines.filter(
          (line) => line.right > box.x && line.top < box.y + box.height && line.bottom > box.y
        ).length
      }, buttonBox)
    expect(covered).toBe(0)

    await button.tap()
    await menu(page).getByRole('menuitemradio', { name: 'Task list' }).tap()
    await expect(preview(page).getByRole('checkbox')).toHaveCount(2)
    await expect(preview(page).getByRole('checkbox').first()).toBeChecked()
  })
})
