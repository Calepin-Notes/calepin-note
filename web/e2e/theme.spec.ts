import { expect, test, type Page } from '@playwright/test'
import {
  darkColors,
  graphiteDarkColors,
  graphiteLightColors,
  lightColors,
  themeColors,
} from '@calepin/shared/brand'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'theme')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${red}, ${green}, ${blue})`
}

const appearance = (page: Page) => page.getByTestId('appearance-section')
const pageBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)

async function openAppearanceSettings(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Settings' }).click()
  await expect(appearance(page)).toBeVisible()
}

test('the dark theme chosen in the settings applies at once and is kept after a reload', async ({ page }) => {
  await openAppearanceSettings(page)
  await expect(appearance(page).getByRole('radio', { name: 'Match system' })).toBeChecked()

  await appearance(page).getByText('Dark', { exact: true }).click()

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await pageBackground(page)).toBe(rgb(darkColors.cream))

  await page.reload()

  await expect(appearance(page).getByRole('radio', { name: 'Dark' })).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await pageBackground(page)).toBe(rgb(darkColors.cream))
})

test('the Graphite color theme chosen in the settings applies at once and is kept after a reload', async ({
  page,
}) => {
  await openAppearanceSettings(page)
  await expect(appearance(page).getByRole('radio', { name: /^Calepin/ })).toBeChecked()

  await appearance(page).getByText('Graphite (gray and blue)', { exact: true }).click()

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-light')
  expect(await pageBackground(page)).toBe(rgb(graphiteLightColors.cream))

  await appearance(page).getByText('Dark', { exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-dark')

  await page.reload()

  await expect(appearance(page).getByRole('radio', { name: /^Graphite/ })).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-dark')
  expect(await pageBackground(page)).toBe(rgb(graphiteDarkColors.cream))
})

test.describe('on a system that prefers a dark scheme', () => {
  test.use({ colorScheme: 'dark' })

  test('follows the system by default and can be forced to light', async ({ page }) => {
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await pageBackground(page)).toBe(rgb(darkColors.cream))

    await openAppearanceSettings(page)
    await expect(appearance(page).getByRole('radio', { name: 'Match system' })).toBeChecked()
    await appearance(page).getByText('Light', { exact: true }).click()

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await pageBackground(page)).toBe(rgb(lightColors.cream))
    await expect(page.locator('meta[name="theme-color"][media*="dark"]')).toHaveAttribute(
      'content',
      themeColors.light.theme
    )

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })
})
