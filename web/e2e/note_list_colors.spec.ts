import { expect, test, type Locator, type Page } from '@playwright/test'
import { lightColors, nordLightColors } from '@calepin/shared/brand'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/** Dates and state marks use the secondary text color, never the accent (issue #314). */
const noteList = (page: Page) => page.getByTestId('note-list')
const row = (page: Page, title: string) => noteList(page).getByTestId('note-item').filter({ hasText: title })

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${red}, ${green}, ${blue})`
}

async function createNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  const titleField = panel.getByRole('textbox', { name: 'Title' })
  // The new note is open, not the previous one still, which would be renamed.
  await expect(titleField).toHaveValue('')
  await expect(titleField).toBeFocused()
  await titleField.fill(title)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel).toHaveAttribute('data-saved', 'true')
}

async function expectSecondary(page: Page, secondary: string): Promise<void> {
  const date = (title: string): Locator => row(page, title).locator('time')
  await expect(date('Selected')).toHaveCSS('color', rgb(secondary))
  await expect(date('Other')).toHaveCSS('color', rgb(secondary))
  await row(page, 'Other').hover()
  await expect(date('Other')).toHaveCSS('color', rgb(secondary))
  await expect(page.getByTitle('Default notebook')).toHaveCSS('color', rgb(secondary))
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test.describe(`on a ${viewport.width} px wide screen`, () => {
    test.use({ viewport })

    test('dates and the default notebook mark are secondary text, in another theme too', async ({ page }) => {
      await signUp(page, 'dates')
      await createNote(page, 'Other')
      await createNote(page, 'Selected')

      await expectSecondary(page, lightColors['cocoa-soft'])

      await openSettingsTab(page, 'Appearance')
      await page.getByTestId('appearance-section').getByText('Nord', { exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')
      await page.goto('/')
      await noteList(page).getByRole('button', { name: 'Selected' }).click()

      await expectSecondary(page, nordLightColors['cocoa-soft'])
    })
  })
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the date of a note is secondary text', async ({ page }) => {
    await signUp(page, 'dates-phone')
    await page.getByTestId('notebook-tree').getByText('Inbox').click()
    await page.getByRole('button', { name: 'New note', exact: true }).click()
    await page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' }).fill('Pocket')
    await expect(page.getByTestId('note-panel')).toHaveAttribute('data-saved', 'true')

    await page.reload()

    await expect(row(page, 'Pocket').locator('time')).toHaveCSS('color', rgb(lightColors['cocoa-soft']))
  })
})
