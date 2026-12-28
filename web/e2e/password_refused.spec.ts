import { expect, test, type Locator } from '@playwright/test'
import { signUp } from './session'

/**
 * After a refused password, the focus is back in the field with its text
 * selected: typing replaces it (issue #344). The button clicked is disabled
 * while the request is away, which used to drop the focus.
 */

const selectedText = (field: Locator) =>
  field.evaluate((input: HTMLInputElement) =>
    input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0)
  )

test('sign-in: a wrong password is asked again, ready to be replaced', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('nobody@example.test')
  const password = page.getByLabel('Password')
  await password.fill('wrong password')

  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page.getByRole('alert')).toContainText('Incorrect email or password.')
  await expect(password).toBeFocused()
  expect(await selectedText(password)).toBe('wrong password')
  await page.keyboard.type('another one')
  await expect(password).toHaveValue('another one')
})

test('two-factor setup and password change: a wrong password is asked again', async ({ page }) => {
  await signUp(page, 'password-refused')
  await page.goto('/settings/account')
  const form = page.getByTestId('password-change-form')
  const current = form.getByLabel('Current password')
  await current.fill('not my password')
  await form.getByLabel('New password').fill('a brand new password')

  await form.getByRole('button', { name: 'Change my password' }).click()

  await expect(form.getByRole('alert')).toContainText('Your current password is incorrect.')
  await expect(current).toBeFocused()

  await page.getByRole('button', { name: 'Turn on', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const password = dialog.getByLabel('Password')
  await password.fill('wrong password')
  await dialog.getByRole('button', { name: 'Continue' }).click()

  await expect(dialog.getByRole('alert')).toContainText('Incorrect password.')
  await expect(password).toBeFocused()
  expect(await selectedText(password)).toBe('wrong password')
})
