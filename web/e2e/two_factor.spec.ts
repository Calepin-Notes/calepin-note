import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { recoveryCodeCount, recoveryCodePattern, twoFactorErrorCodes } from '@calepin/shared'
import { violations } from './axe'
import { E2E_PASSWORD, signIn, signOut, signUp } from './session'
import { freshTotpCode, wrongTotpCode } from './totp'

/**
 * Two-factor authentication (SPEC §8.8): turned on in the settings with a
 * real TOTP code computed from the secret shown, then asked at sign-in
 * (code of the app or single-use recovery code), and turned off again.
 */
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const section = (page: Page) => page.getByTestId('security-section')
const status = (page: Page) => page.getByTestId('two-factor-status')

/**
 * Sends a two-factor form by its button. The journey sends more two-factor
 * requests in a minute than the server takes from one address by default
 * (ten): the end-to-end server raises that limit (`TWO_FACTOR_LIMIT_PER_MINUTE`).
 */
async function send(scope: Page | Locator, name: string): Promise<void> {
  await scope.getByRole('button', { name }).click()
}

async function openSettings(page: Page): Promise<void> {
  await sidebar(page).getByRole('link', { name: 'Settings' }).click()
  await expect(section(page)).toBeVisible()
}

/** The password step of the sign-in; an account with two-factor authentication then sees the second one. */
async function givePassword(page: Page, email: string): Promise<void> {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible()
}

/** After a refused code, the field has the focus and its text selected: the next code replaces it. */
async function expectReadyForNextCode(field: Locator): Promise<void> {
  await expect(field).toBeFocused()
  const { selected, value } = await field.evaluate((element) => {
    const { selectionStart, selectionEnd, value } = element as HTMLInputElement
    return { selected: value.slice(selectionStart ?? 0, selectionEnd ?? 0), value }
  })
  expect(value).not.toBe('')
  expect(selected).toBe(value)
}

async function recoveryCodesOf(dialog: Locator): Promise<string[]> {
  const items = dialog.getByTestId('recovery-code')
  await expect(items).toHaveCount(recoveryCodeCount)
  return items.allTextContents()
}

/** Everything the app keeps on the device: both web storages and every IndexedDB database. */
function deviceStorageDump(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const stores: string[] = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })]
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      for (const storeName of Array.from(db.objectStoreNames)) {
        const rows = await new Promise<unknown[]>((resolve, reject) => {
          const request = db.transaction(storeName).objectStore(storeName).getAll()
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        stores.push(JSON.stringify(rows))
      }
      db.close()
    }
    return stores.join('\n')
  })
}

test('turn on two-factor authentication, sign in with a code then recovery codes, and turn it off', async ({
  page,
}) => {
  // Each 30 s code works once: the journey may wait for the next time step (freshTotpCode).
  test.setTimeout(120_000)
  const email = await signUp(page, 'two-factor')
  await openSettings(page)
  await expect(status(page)).toHaveText('Two-factor authentication is off.')

  // Leaving before the code is confirmed turns nothing on.
  await section(page).getByRole('button', { name: 'Turn on' }).click()
  const setup = page.getByRole('dialog', { name: 'Turn on two-factor authentication' })
  await setup.getByLabel('Password').fill('not-the-password-1')
  await send(setup, 'Continue')
  await expect(setup.getByRole('alert')).toHaveText('Incorrect password.')
  await setup.getByLabel('Password').fill(E2E_PASSWORD)
  await send(setup, 'Continue')
  await expect(setup.getByTestId('copyable-value')).toHaveText(/^[A-Z2-7]{16,}$/)
  await setup.getByRole('button', { name: 'Cancel' }).click()
  await expect(setup).toBeHidden()
  await page.reload()
  await expect(status(page)).toHaveText('Two-factor authentication is off.')

  // Turn it on: the QR code and the key, a real code, then the recovery codes once.
  await section(page).getByRole('button', { name: 'Turn on' }).click()
  await setup.getByLabel('Password').fill(E2E_PASSWORD)
  await send(setup, 'Continue')
  const codeField = setup.getByLabel('Authentication code')
  await expect(codeField).toBeFocused()
  const secret = (await setup.getByTestId('copyable-value').textContent())?.trim() ?? ''
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/)
  const qr = setup.getByRole('img', { name: 'QR code to scan with your authenticator app' })
  await expect(qr).toBeVisible()
  expect(await violations(page)).toEqual([])
  // A scanner needs dark on light: the picture does not follow a dark theme.
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(qr.locator('rect')).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await expect(qr.locator('path')).toHaveCSS('fill', 'rgb(0, 0, 0)')
  // Polled: the buttons fade to the colors of the new theme, checked once they are there.
  await expect.poll(() => violations(page)).toEqual([])
  await page.emulateMedia({ colorScheme: 'light' })

  await codeField.fill(await wrongTotpCode(secret))
  await send(setup, 'Turn on')
  await expect(setup.getByRole('alert')).toContainText('This code is not valid')
  await expectReadyForNextCode(codeField)
  await codeField.fill(await freshTotpCode(secret))
  await setup.getByRole('button', { name: 'Turn on' }).click()
  const codes = await recoveryCodesOf(setup)
  for (const code of codes) expect(code).toMatch(recoveryCodePattern)
  expect(new Set(codes).size).toBe(recoveryCodeCount)
  await expect(setup.getByTestId('copyable-value')).toHaveCount(0)
  expect(await violations(page)).toEqual([])

  const downloading = page.waitForEvent('download')
  await setup.getByRole('button', { name: 'Download (.txt)' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/recovery-codes\.txt$/)
  const saved = await readFile(await download.path(), 'utf8')
  for (const code of codes) expect(saved).toContain(code)

  // Neither the secret nor the codes are kept on the device or put in the address.
  const stored = await deviceStorageDump(page)
  for (const sensitive of [secret, ...codes]) expect(stored).not.toContain(sensitive)
  expect(page.url()).not.toContain(secret)

  await setup.getByRole('button', { name: 'I saved them' }).click()
  await expect(setup).toBeHidden()
  await expect(status(page)).toHaveText('Two-factor authentication is on.')
  await page.reload()
  await expect(status(page)).toHaveText('Two-factor authentication is on.')
  await expect(section(page).getByRole('button', { name: 'New recovery codes' })).toBeVisible()

  // Sign in: the password, then the code, back to the page that was asked for.
  await signOut(page)
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await givePassword(page, email)
  const signInCode = page.getByLabel('Authentication code')
  await expect(signInCode).toBeFocused()
  await expect(signInCode).toHaveAttribute('autocomplete', 'one-time-code')
  await expect(signInCode).toHaveAttribute('inputmode', 'numeric')
  expect(await violations(page)).toEqual([])
  await signInCode.fill(await wrongTotpCode(secret))
  await send(page, 'Verify')
  await expect(page.getByRole('alert')).toContainText('This code is not valid')
  await expectReadyForNextCode(signInCode)
  await expect(page).toHaveURL(/\/login/)
  const current = await freshTotpCode(secret)
  // Typed as authenticator apps show it, in two groups.
  await signInCode.fill(`${current.slice(0, 3)} ${current.slice(3)}`)
  await page.getByRole('button', { name: 'Verify' }).click()
  await expect(page).toHaveURL('/settings/account')
  await expect(status(page)).toHaveText('Two-factor authentication is on.')

  // "Back" returns to the password and gives up the pending sign-in; a recovery code signs in once.
  await signOut(page)
  await givePassword(page, email)
  const forgotten = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/two-factor') && response.request().method() === 'DELETE'
  )
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  expect((await forgotten).status()).toBe(204)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  // The server forgot the accepted password: even a right code no longer signs in.
  const cookies = await page.context().cookies()
  const xsrf = decodeURIComponent(cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '')
  const refused = await page.request.post('/api/auth/two-factor', {
    data: { code: await freshTotpCode(secret, { spent: false }) },
    headers: { 'X-XSRF-TOKEN': xsrf },
  })
  expect(refused.status()).toBe(401)
  expect(await refused.json()).toMatchObject({ code: twoFactorErrorCodes.challengeExpired })
  await givePassword(page, email)
  await page.getByRole('button', { name: 'Use a recovery code' }).click()
  const recoveryField = page.getByLabel('Recovery code')
  await expect(recoveryField).toBeFocused()
  expect(await violations(page)).toEqual([])
  const [first = '', second = '', third = ''] = codes
  await recoveryField.fill(first.toLowerCase().replace('-', ' '))
  await send(page, 'Verify')
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()

  // The same recovery code is refused the next time; another one works.
  await signOut(page)
  await givePassword(page, email)
  await page.getByRole('button', { name: 'Use a recovery code' }).click()
  await recoveryField.fill(first)
  await send(page, 'Verify')
  await expect(page.getByRole('alert')).toContainText('This code is not valid')
  await expectReadyForNextCode(recoveryField)
  await recoveryField.fill(second)
  await send(page, 'Verify')
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()

  // New recovery codes, shown once, replace the previous ones.
  await openSettings(page)
  await section(page).getByRole('button', { name: 'New recovery codes' }).click()
  const regenerate = page.getByRole('dialog', { name: 'New recovery codes' })
  await regenerate.getByLabel('Password').fill(E2E_PASSWORD)
  await regenerate.getByRole('button', { name: 'Use a recovery code' }).click()
  const regenerateCode = regenerate.getByLabel('Recovery code')
  await regenerateCode.fill(first)
  await send(regenerate, 'Create new codes')
  await expect(regenerate.getByRole('alert')).toContainText('This code is not valid')
  await expectReadyForNextCode(regenerateCode)
  await regenerateCode.fill(third)
  expect(await violations(page)).toEqual([])
  await send(regenerate, 'Create new codes')
  const newCodes = await recoveryCodesOf(regenerate)
  for (const code of newCodes) expect(codes).not.toContain(code)
  await regenerate.getByRole('button', { name: 'I saved them' }).click()
  await expect(regenerate).toBeHidden()
  await expect(status(page)).toHaveText('Two-factor authentication is on.')

  // Turn it off, with the password and a code: the next sign-in asks for the password only.
  await section(page).getByRole('button', { name: 'Turn off' }).click()
  const turnOff = page.getByRole('dialog', { name: 'Turn off two-factor authentication?' })
  await expect(turnOff).toContainText('Signing in will only ask for your password')
  expect(await violations(page)).toEqual([])
  await turnOff.getByLabel('Password').fill(E2E_PASSWORD)
  await turnOff.getByLabel('Authentication code').fill(await freshTotpCode(secret))
  await turnOff.getByRole('button', { name: 'Turn off' }).click()
  await expect(turnOff).toBeHidden()
  await expect(status(page)).toHaveText('Two-factor authentication is off.')
  await page.reload()
  await expect(status(page)).toHaveText('Two-factor authentication is off.')
  await signOut(page)
  await signIn(page, email)
  await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeHidden()
})
