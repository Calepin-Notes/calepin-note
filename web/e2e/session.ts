import { expect, test, type Page } from '@playwright/test'

export const E2E_PASSWORD = 'e2e-password-123'

/**
 * Registers a fresh account (English UI) and waits for the notes screen and
 * for its default notebook to reach the server.
 *
 * The account is created through the API, not the registration form (which
 * e2e/auth.spec.ts covers): `page.request` shares the browser context's
 * cookies, so the session it opens is the page's.
 */
export async function signUp(page: Page, prefix = 'e2e'): Promise<string> {
  const email = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.test`
  await registerThroughApi(page, email)
  // The first device creates the default notebook after an empty first pull. Wait
  // for it to reach the server: a page closed sooner leaves the account without
  // one, and every later device creates its own Inbox.
  const pushed = page.waitForResponse(
    (response) => response.url().includes('/api/sync/push') && response.ok()
  )
  await page.goto('/')
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await pushed
  return email
}

/**
 * `POST /api/auth/register` like the form sends it: any answer of the API
 * carries the XSRF-TOKEN cookie, sent back as the X-XSRF-TOKEN header.
 */
async function registerThroughApi(page: Page, email: string): Promise<void> {
  await page.request.get('/api/auth/me', { failOnStatusCode: false })
  const cookies = await page.context().cookies()
  const xsrf = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')
  const response = await page.request.post('/api/auth/register', {
    data: { email, password: E2E_PASSWORD, locale: 'en' },
    headers: {
      Accept: 'application/json',
      ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf.value) } : {}),
    },
  })
  expect(response.status(), await response.text()).toBe(201)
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
  const signedIn = page.getByText(`Signed in as ${email}`)
  const throttled = page.getByText('Too many attempts. Try again later.')
  await expect(signedIn.or(throttled)).toBeVisible()
  if (await signedIn.isVisible()) return
  await retryThrottledSignIn(page, signedIn)
}

/**
 * The whole suite signs in more often than the per-address login limit
 * allows in one minute (30): wait for the window to pass, trying again
 * every 10 s, with the test's time extended accordingly.
 */
async function retryThrottledSignIn(page: Page, signedIn: ReturnType<Page['getByText']>): Promise<void> {
  test.info().setTimeout(test.info().timeout + 90_000)
  await expect(async () => {
    if (await signedIn.isVisible()) return
    await page.getByRole('button', { name: 'Sign in' }).click({ timeout: 2_000 })
    await expect(signedIn).toBeVisible({ timeout: 3_000 })
  }).toPass({ intervals: [10_000], timeout: 80_000 })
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

/**
 * Leaves the first-launch assistant with "Skip setup" (SPEC §8.9). It opens
 * once per account on the first entry into the notes after the theme step:
 * `signUp` accounts never see it (their address is not verified, so they
 * have not been through the theme step), a test that verifies its account
 * does. Waits for the account to record it.
 */
export async function skipOnboarding(page: Page): Promise<void> {
  const wizard = page.getByTestId('onboarding-wizard')
  await expect(wizard).toBeVisible()
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.ok()
  )
  await wizard.getByRole('button', { name: 'Skip setup' }).click()
  await recorded
  await expect(wizard).toBeHidden()
}
