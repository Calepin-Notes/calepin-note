import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'template-gallery')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const gallery = (page: Page) => page.getByTestId('template-gallery')
const entry = (page: Page, title: string) =>
  gallery(page)
    .getByTestId('gallery-entry')
    .filter({ has: page.getByText(title, { exact: true }) })

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Settings' }).click()
  await expect(gallery(page).getByRole('heading', { name: 'Template gallery' })).toBeVisible()
}

test('filters, searches, previews and adds a gallery template, kept after a reload', async ({ page }) => {
  await openSettings(page)

  // Theme filter, then a search inside every theme.
  await gallery(page).getByRole('button', { name: 'Study and learning' }).click()
  await expect(gallery(page).getByTestId('gallery-entry')).toHaveCount(2)
  await gallery(page).getByRole('button', { name: 'All', exact: true }).click()
  await gallery(page).getByLabel('Search the gallery').fill('reproduce')
  await expect(gallery(page).getByTestId('gallery-entry')).toHaveCount(1)
  await expect(entry(page, 'Bug report')).toBeVisible()

  // Preview: the note it would create, without front matter nor agent block.
  await entry(page, 'Bug report').getByRole('button', { name: 'Preview' }).click()
  const preview = page.getByRole('dialog', { name: 'Preview of Bug report' })
  await expect(preview.getByTestId('gallery-preview').getByRole('heading', { name: 'Bug:' })).toBeVisible()
  await expect(preview.getByTestId('gallery-preview')).toContainText('Steps to reproduce')
  await expect(preview.getByTestId('gallery-preview')).not.toContainText('agent:')
  await preview.getByRole('button', { name: 'Add to my templates' }).click()
  await expect(preview).toBeHidden()

  await expect(entry(page, 'Bug report').getByTestId('gallery-added')).toHaveText('Added')
  await expect(page.getByTestId('templates-settings').getByTestId('template-row')).toContainText([
    'Bug report',
  ])

  // Full reload: the copy and its gallery key come from the local database.
  await page.reload()
  await expect(gallery(page).getByRole('heading', { name: 'Template gallery' })).toBeVisible()
  await expect(page.getByTestId('templates-settings').getByTestId('template-row')).toContainText([
    'Bug report',
  ])
  await expect(entry(page, 'Bug report').getByTestId('gallery-added')).toHaveText('Added')
  await expect(entry(page, 'Reading note').getByTestId('gallery-added')).toHaveCount(0)
})
