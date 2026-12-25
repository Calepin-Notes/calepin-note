import { expect, test } from '@playwright/test'
import { waitForMailLink } from './mailpit'
import { signOut, skipOnboarding } from './session'

test('sign up, confirm the e-mail, sign out and sign back in', async ({ page }) => {
  const email = `e2e-${Date.now()}@example.test`
  const password = 'e2e-password-123'

  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create my account' }).click()

  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(page.getByText(/Confirm your email address/)).toBeVisible()

  const link = await waitForMailLink(email, '/verify-email')
  await page.goto(link)
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible()

  // First entry of a verified account: the theme step, once (e2e/theme.spec.ts).
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL('/welcome')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page).toHaveURL('/')
  // Then the first-launch assistant, once (e2e/onboarding.spec.ts).
  await skipOnboarding(page)
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(page.getByText(/Confirm your email address/)).toBeHidden()

  await page.reload()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()

  await signOut(page)

  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('wrong-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.')

  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
})

test('reset a forgotten password', async ({ page }) => {
  const email = `reset-${Date.now()}@example.test`
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('first-password-1')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await signOut(page)

  await page.getByRole('link', { name: 'Forgot your password?' }).click()
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send the link' }).click()
  await expect(page.getByText(/a link is on its way/)).toBeVisible()

  const link = await waitForMailLink(email, '/reset-password')
  await page.goto(link)
  await page.getByLabel('New password').fill('second-password-2')
  await page.getByRole('button', { name: 'Save the new password' }).click()
  await expect(page.getByText(/Your password has been changed/)).toBeVisible()

  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('second-password-2')
  await page.getByRole('button', { name: 'Sign in' }).click()
  // The reset link confirmed the address: first entry of a verified account, theme step.
  await expect(page).toHaveURL('/welcome')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
})

test('protected pages redirect to sign in', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login\?redirect=/)
})

test('a French browser gets the app in English, and the language chosen stays after a reload', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR', serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto('/register')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  // The server's own messages follow the page, not the browser.
  const request = page.waitForRequest((sent) => sent.url().endsWith('/api/auth/register'))
  await page.getByLabel('Email').fill(`english-${Date.now()}@example.test`)
  await page.getByLabel('Password').fill('a-long-password-1')
  await page.getByRole('button', { name: 'Create my account' }).click()
  const sent = await request
  expect((await sent.allHeaders())['accept-language']).toBe('en')
  expect(sent.postDataJSON()).toMatchObject({ locale: 'en' })
  await context.close()

  const other = await browser.newContext({ locale: 'fr-FR', serviceWorkers: 'block' })
  const visitor = await other.newPage()
  await visitor.goto('/login')
  await visitor.getByLabel('Language').selectOption('fr')
  await expect(visitor.getByLabel('Mot de passe')).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByLabel('Mot de passe')).toBeVisible()
  await expect(visitor.locator('html')).toHaveAttribute('lang', 'fr')
  await other.close()
})

test('a link of the French site opens the sign-up in French, until another choice', async ({ page }) => {
  await page.goto('/register?lang=fr')

  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByLabel('Mot de passe')).toBeVisible()

  await page.reload()

  await expect(page.getByLabel('Mot de passe')).toBeVisible()

  await page.locator('select').selectOption('en')
  await page.reload()

  await expect(page.getByLabel('Password')).toBeVisible()
})
