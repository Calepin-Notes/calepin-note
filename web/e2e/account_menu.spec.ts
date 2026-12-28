import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { accountButton, signIn, signUp } from './session'

/**
 * No app header on a computer or a tablet (issues #310, #58): the account
 * menu is at the top of the sidebar, and stays reachable without it.
 */
let email: string

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'account-menu')
  await page.close()
})

const sidebar = (page: Page) => page.getByTestId('sidebar-column')

/** The whole menu is on screen, not cut by a column. */
async function expectMenuOnScreen(page: Page): Promise<void> {
  await accountButton(page, email).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByText(`Signed in as ${email}`)).toBeInViewport({ ratio: 1 })
  await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(accountButton(page, email)).toBeFocused()
}

test('the sidebar holds the logo and the account menu, without a header above', async ({ page }) => {
  await signIn(page, email, { goto: true })

  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(sidebar(page).getByRole('img', { name: 'Calepin Notes' })).toBeVisible()
  await expect(sidebar(page).getByTestId('account-menu')).toBeVisible()
  await expectMenuOnScreen(page)
  await accountButton(page, email).click()
  expect(await violations(page)).toEqual([])
})

test('the language chosen in the menu is kept after a reload', async ({ page }) => {
  // An account of its own: the language is kept on the account.
  const own = await signUp(page, 'account-menu-language')
  await accountButton(page, own).click()
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await expect(page.getByRole('button', { name: `Compte : ${own}` })).toBeVisible()

  await page.reload()

  await page.getByRole('button', { name: `Compte : ${own}` }).click()
  await expect(page.getByRole('menuitemradio', { name: 'Français' })).toBeChecked()
})

test('the menu opens the settings, where it stays while the page scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await signIn(page, email, { goto: true })
  await accountButton(page, email).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings\/account$/)
  await expect(page.getByRole('heading', { name: 'Security' })).toBeAttached()

  await page.getByTestId('settings-page').hover()
  await page.mouse.wheel(0, 3000)

  await expect(page.getByRole('heading', { name: 'Account', exact: true })).not.toBeInViewport()
  await expect(page.getByTestId('sync-indicator')).toBeInViewport({ ratio: 1 })
  await expectMenuOnScreen(page)
})

for (const path of ['/help', '/stats']) {
  test(`${path} has the account menu without a sidebar`, async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.goto(path)

    await expectMenuOnScreen(page)
  })
}

test.describe('tablet in portrait', () => {
  test.use({ viewport: { width: 834, height: 1194 }, hasTouch: true })

  test('keeps the account menu with the sidebar, then the note list, folded', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await expect(page.getByTestId('list-column').getByTestId('account-menu')).toBeVisible()
    // Only the e-mail banner is above the columns (three rows of header before).
    const alerts = await page.getByTestId('app-alerts').boundingBox()
    const list = await page.getByTestId('list-column').boundingBox()
    expect(alerts?.y).toBe(0)
    expect(list?.y).toBe(alerts?.height)
    await expectMenuOnScreen(page)

    await page.getByRole('button', { name: 'Hide note list' }).click()
    await expect(page.getByTestId('editor-column').getByTestId('account-menu')).toBeVisible()
    await expectMenuOnScreen(page)

    await page.getByRole('button', { name: 'Show note list' }).click()
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(sidebar(page).getByTestId('account-menu')).toBeVisible()
    await expectMenuOnScreen(page)
  })
})
