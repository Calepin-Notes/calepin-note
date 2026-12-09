import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'outline')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const outline = (page: Page) => page.getByRole('navigation', { name: 'Note outline' })

test('the outline jumps between sections and follows the position', async ({ page }) => {
  const title = `Outline ${Date.now()}`
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  const filler = Array.from({ length: 60 }, (_, index) => `Line ${index + 1}`).join('\n\n')
  await page.keyboard.insertText(`# Intro\n\n${filler}\n\n## Details\n\n${filler}\n\n# End\n`)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.keyboard.press('ControlOrMeta+e')

  await panel(page).getByRole('button', { name: 'Note outline' }).click()
  await expect(outline(page).getByRole('button')).toHaveText(['Intro', 'Details', 'End'])
  await expect(outline(page).getByRole('button', { name: 'Intro' })).toHaveAttribute(
    'aria-current',
    'location'
  )

  await outline(page).getByRole('button', { name: 'Details' }).click()
  await expect(preview(page).getByRole('heading', { name: 'Details' })).toBeInViewport()
  await expect(outline(page).getByRole('button', { name: 'Details' })).toHaveAttribute(
    'aria-current',
    'location'
  )

  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: title }).click()
  await panel(page).getByRole('button', { name: 'Note outline' }).click()
  await expect(outline(page).getByRole('button')).toHaveText(['Intro', 'Details', 'End'])
})
