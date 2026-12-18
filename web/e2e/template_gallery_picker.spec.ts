import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * The template gallery outside the settings (issue #238): in the picker,
 * in the "New note" menu and in the palette, and the setting that hides it.
 * The gallery is offered by default; each test leaves it that way.
 */
let email: string

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'gallery-picker')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const noteList = (page: Page) => page.getByTestId('note-list')
const picker = (page: Page) => page.getByRole('dialog', { name: 'Choose a template' })
const showInPicker = (page: Page) =>
  page
    .getByTestId('template-gallery')
    .getByRole('checkbox', { name: 'Offer the gallery when creating a note' })

async function expectNoUserTemplate(page: Page): Promise<void> {
  await openSettingsTab(page, 'Notes')
  await expect(page.getByTestId('templates-settings').getByText('No template yet.')).toBeVisible()
}

test('uses a gallery template from Ctrl/Cmd+T without copying it, kept after a reload', async ({ page }) => {
  // Ctrl/Cmd+T belongs to the browser tab; the second default binding reaches the app.
  await page.keyboard.press('ControlOrMeta+Alt+t')
  await picker(page).getByLabel('Search templates').fill('code review')
  await expect(picker(page).getByRole('option', { name: 'Code review' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(picker(page).getByRole('group', { name: 'Gallery · Software development' })).toBeVisible()
  await picker(page).getByRole('button', { name: 'Use this template' }).click()

  await expect(picker(page)).toBeHidden()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(/^Review:/)
  await expect(panel(page).getByLabel('Status')).toHaveValue('active')
  await expect(panel(page).getByTestId('note-tags')).toContainText('#code review')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')

  await page.reload()
  await expect(
    noteList(page)
      .getByRole('button', { name: /^Review:/ })
      .first()
  ).toBeVisible()
  await expectNoUserTemplate(page)
})

test('the New note menu opens the picker on the gallery', async ({ page }) => {
  await page.getByRole('button', { name: 'Create from a template' }).click()
  await page.getByRole('menuitem', { name: 'From the gallery…' }).click()

  await expect(picker(page).getByRole('option', { name: 'Meeting notes' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await picker(page).getByRole('button', { name: 'Use this template' }).click()

  await expect(picker(page)).toBeHidden()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(/^Meeting \d{4}-\d{2}-\d{2}:/)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await expect(
    noteList(page)
      .getByRole('button', { name: /^Meeting \d{4}/ })
      .first()
  ).toBeVisible()
})

test('hiding the gallery takes it out of the picker, kept after a reload', async ({ page }) => {
  await openSettingsTab(page, 'Notes')
  await showInPicker(page).uncheck()
  await page.reload()
  await expect(showInPicker(page)).not.toBeChecked()

  await page.getByRole('link', { name: 'Back to notes' }).click()
  // The picker is mounted with the notes screen.
  await expect(noteList(page)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Alt+t')
  await expect(picker(page).getByTestId('template-picker-empty')).toBeVisible()
  await expect(picker(page).getByRole('option')).toHaveCount(0)
  await picker(page).getByRole('button', { name: 'Cancel' }).click()

  await openSettingsTab(page, 'Notes')
  await showInPicker(page).check()
  await expect(showInPicker(page)).toBeChecked()
})

test('the palette command opens the gallery in the settings', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await palette.getByRole('combobox').fill('>template gallery')
  await expect(palette.getByRole('option').first()).toContainText('Browse the template gallery')
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/settings\/notes#template-gallery$/)
  await expect(
    page.getByTestId('template-gallery').getByRole('heading', { name: 'Template gallery' })
  ).toBeInViewport()
})
