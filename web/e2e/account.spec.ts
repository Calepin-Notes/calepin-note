import { expect, test, type Page } from '@playwright/test'
import { waitForMailLink } from './mailpit'
import { E2E_PASSWORD, signIn, signOut, signUp, skipOnboarding } from './session'

/**
 * Account settings (SPEC §9, phase 13): the language belongs to the account,
 * a new password signs the other sessions out, and a new e-mail address
 * only takes effect once the link sent to it is opened.
 */
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const section = (page: Page) => page.getByTestId('account-section')

async function openSettings(page: Page): Promise<void> {
  await sidebar(page).getByRole('link', { name: 'Settings' }).click()
  await expect(section(page)).toBeVisible()
}

test('the language chosen in the settings follows the account, after a reload and on another device', async ({
  page,
  browser,
}) => {
  const email = await signUp(page, 'language')
  await openSettings(page)
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.request().method() === 'PATCH'
  )

  await section(page).getByLabel('Language').selectOption('fr')

  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()
  expect((await recorded).ok()).toBe(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()
  await expect(section(page).getByLabel('Langue')).toHaveValue('fr')

  const other = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' })
  const otherPage = await other.newPage()
  await otherPage.goto('/login')
  await otherPage.getByLabel('Email').fill(email)
  await otherPage.getByLabel('Password').fill(E2E_PASSWORD)
  await otherPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(otherPage.getByText(`Connecté en tant que ${email}`)).toBeVisible()
  await other.close()
})

test('a new password keeps this session, signs the others out and is the one to sign in with', async ({
  page,
  browser,
}) => {
  const email = await signUp(page, 'password')
  const other = await browser.newContext({ serviceWorkers: 'block' })
  const otherPage = await other.newPage()
  await signIn(otherPage, email, { goto: true })
  await openSettings(page)
  const form = page.getByTestId('password-change-form')
  const newPassword = 'a-brand-new-password-1'

  await form.getByLabel('Current password').fill(E2E_PASSWORD)
  await form.getByLabel('New password').fill(newPassword)
  await form.getByRole('button', { name: 'Change my password' }).click()

  await expect(form.getByText('Your other sessions were signed out.')).toBeVisible()
  await page.reload()
  await expect(section(page)).toBeVisible()
  await otherPage.reload()
  await expect(otherPage).toHaveURL(/\/login/)
  await other.close()

  await signOut(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(newPassword)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
})

test('a wrong current password changes nothing', async ({ page }) => {
  await signUp(page, 'wrong-password')
  await openSettings(page)
  const form = page.getByTestId('password-change-form')

  await form.getByLabel('Current password').fill('not-my-password')
  await form.getByLabel('New password').fill('a-brand-new-password-1')
  await form.getByRole('button', { name: 'Change my password' }).click()

  await expect(form.getByText('Your current password is incorrect.')).toBeVisible()
})

test('a new e-mail address takes effect once its link is opened, and the old one is told', async ({ page }) => {
  const oldEmail = await signUp(page, 'email-old')
  const newEmail = oldEmail.replace('email-old', 'email-new')
  await openSettings(page)
  const form = page.getByTestId('email-change-form')

  await form.getByLabel('New email address').fill(newEmail)
  await form.getByLabel('Current password').fill(E2E_PASSWORD)
  await form.getByRole('button', { name: 'Change my email address' }).click()

  await expect(form.getByText(`A confirmation link was sent to ${newEmail}.`)).toBeVisible()
  await expect(form.getByText(`Current address: ${oldEmail}`)).toBeVisible()

  await page.goto(await waitForMailLink(newEmail, '/confirm-email-change'))
  await expect(page.getByTestId('email-change-done')).toBeVisible()
  // The link proves the new address: the account is now verified, so its
  // first entry shows the theme step and the first-launch assistant, once.
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL('/welcome')
  await page.getByRole('button', { name: 'Skip' }).click()
  await skipOnboarding(page)
  await expect(page.getByText(`Signed in as ${newEmail}`)).toBeVisible()
  await page.reload()
  await expect(page.getByText(`Signed in as ${newEmail}`)).toBeVisible()
  expect(await waitForMailLink(oldEmail, '/forgot-password')).toBe('/forgot-password')
})
