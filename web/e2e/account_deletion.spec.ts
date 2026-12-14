import { expect, test, type Page } from '@playwright/test'
import { brand } from '@calepin/shared/brand'
import { E2E_PASSWORD, signUp } from './session'

/**
 * Account deletion (SPEC §9): deleted from the settings with the password,
 * the device is wiped and the sign-in page tells when the account will be
 * erased; signing in again opens no session but offers to cancel, which
 * restores the account with its notes.
 */
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const panel = (page: Page) => page.getByTestId('note-panel')
const noteList = (page: Page) => page.getByTestId('note-list')

async function createSyncedNote(page: Page, title: string): Promise<void> {
  const pushed = page.waitForResponse(
    (response) => response.url().includes('/api/sync/push') && response.ok()
  )
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await pushed
}

async function deleteAccount(page: Page): Promise<void> {
  await sidebar(page).getByRole('link', { name: 'Settings' }).click()
  const section = page.getByTestId('delete-account-section')
  await section.getByRole('button', { name: 'Delete my account' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' })
  await dialog.getByRole('button', { name: 'I understand, continue' }).click()
  await dialog.getByLabel('Password').fill(E2E_PASSWORD)
  await dialog.getByRole('button', { name: 'Delete my account for good' }).click()
}

async function givePassword(page: Page, email: string): Promise<void> {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('delete the account, get refused a normal sign-in, cancel and find the notes again', async ({
  page,
}) => {
  const email = await signUp(page, 'deletion')
  const title = `Kept through deletion ${Date.now()}`
  await createSyncedNote(page, title)

  await deleteAccount(page)

  await expect(page).toHaveURL(/\/login\?deleted=/)
  await expect(page.getByTestId('account-deleted-notice')).toContainText('It will be erased for good on')
  const databases = await page.evaluate(() => indexedDB.databases())
  expect(databases.filter((db) => db.name?.startsWith(brand.slug))).toEqual([])

  await givePassword(page, email)

  const pending = page.getByTestId('pending-deletion-step')
  await expect(page.getByRole('heading', { name: 'Account being deleted' })).toBeVisible()
  await expect(pending).toContainText('It will be erased for good on')
  await expect(page.getByText(`Signed in as ${email}`)).toHaveCount(0)
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)

  await pending.getByRole('button', { name: 'Cancel deletion' }).click()

  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await page.reload()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
})

test('a wrong password on a deleted account gets the usual refusal', async ({ page }) => {
  const email = await signUp(page, 'deletion-wrong')
  await deleteAccount(page)
  await expect(page).toHaveURL(/\/login/)

  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.')
  await expect(page.getByTestId('pending-deletion-step')).toHaveCount(0)
})
