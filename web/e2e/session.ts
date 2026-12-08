import { expect, type Page } from '@playwright/test'

export const E2E_PASSWORD = 'e2e-password-123'

/**
 * Registers a fresh account (English UI) and waits for the notes screen.
 */
export async function signUp(page: Page, prefix = 'e2e'): Promise<string> {
  const email = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.test`
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  return email
}

/**
 * Signs in from the login page (navigates to it first when `goto` is set).
 * A fresh browser context starts with an empty local database, so each test
 * signing in to a shared account still starts from a clean slate.
 */
export async function signIn(page: Page, email: string, { goto = false } = {}): Promise<void> {
  if (goto) await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
}

/**
 * Signs out through the confirmation dialog, keeping or erasing local data.
 */
export async function signOut(page: Page, { wipe = false } = {}): Promise<void> {
  await page.getByRole('button', { name: 'Sign out' }).click()
  const dialog = page.getByRole('dialog', { name: 'Sign out' })
  if (wipe) {
    await dialog.getByRole('button', { name: /erase this device/ }).click()
    await expect(dialog.getByRole('alert')).toContainText('lost for good')
    await dialog.getByRole('button', { name: 'Erase for good' }).click()
  } else {
    await dialog.getByRole('button', { name: /^Sign out$/ }).click()
  }
  await expect(page).toHaveURL(/\/login/)
}
