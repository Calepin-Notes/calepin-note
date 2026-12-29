import { expect, test, type Page } from '@playwright/test'
import {
  darkColors,
  graphiteDarkColors,
  graphiteLightColors,
  lightColors,
  nordDarkColors,
  nordLightColors,
  solarizedLightColors,
  themeColors,
  themeFamilies,
  themeNames,
  themeOf,
  themePalettes,
} from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { waitForMailLink } from './mailpit'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${red}, ${green}, ${blue})`
}

const appearance = (page: Page) => page.getByTestId('appearance-section')
const pageBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)

async function openAppearanceSettings(page: Page): Promise<void> {
  await openSettingsTab(page, 'Appearance')
  await expect(appearance(page)).toBeVisible()
}

test.describe('in the settings', () => {
  // The color theme belongs to the account: each test has its own.
  test.beforeEach(async ({ page }) => {
    await signUp(page, 'theme')
  })

  test('the dark theme chosen in the settings applies at once and is kept after a reload', async ({
    page,
  }) => {
    await openAppearanceSettings(page)
    await expect(appearance(page).getByRole('radio', { name: 'Match system' })).toBeChecked()

    await appearance(page).getByText('Dark', { exact: true }).click()

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await pageBackground(page)).toBe(rgb(darkColors.page))

    await page.reload()

    await expect(appearance(page).getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await pageBackground(page)).toBe(rgb(darkColors.page))
  })

  test('the chosen theme and mode are framed in the text color, not like an invalid field, in every theme', async ({
    page,
  }) => {
    await openAppearanceSettings(page)
    await appearance(page).getByTestId('theme-card-nord').click()
    await appearance(page).getByText('Light', { exact: true }).click()
    await page.reload()

    for (const testId of ['theme-card-nord', 'theme-mode-light']) {
      const card = appearance(page).getByTestId(testId)
      await expect(card.getByRole('radio')).toBeChecked()
      await expect(card.locator('svg')).toBeVisible()
      for (const theme of themeNames) {
        await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
        await settledColors(page)
        const { ink, danger } = themePalettes[theme]
        await expect(card).toHaveCSS('border-top-color', rgb(ink))
        expect(ink).not.toBe(danger)
        await expect(card.locator('> span').last()).toHaveCSS(
          'background-color',
          rgb(themePalettes[theme].selected)
        )
        expect(
          await drawnContrast(card, { property: 'border-top-color', from: 'parent' }),
          theme
        ).toBeGreaterThanOrEqual(3)
      }
    }
  })

  test('the Graphite color theme chosen in the settings applies at once and is kept after a reload', async ({
    page,
  }) => {
    await openAppearanceSettings(page)
    await expect(appearance(page).getByRole('radio', { name: 'Calepin' })).toBeChecked()

    await appearance(page).getByText('Graphite', { exact: true }).click()

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-light')
    expect(await pageBackground(page)).toBe(rgb(graphiteLightColors.page))

    await appearance(page).getByText('Dark', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-dark')

    await page.reload()

    await expect(appearance(page).getByRole('radio', { name: 'Graphite' })).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite-dark')
    expect(await pageBackground(page)).toBe(rgb(graphiteDarkColors.page))
  })

  test.describe('on a system that prefers a dark scheme', () => {
    test.use({ colorScheme: 'dark' })

    test('follows the system by default and can be forced to light', async ({ page }) => {
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      expect(await pageBackground(page)).toBe(rgb(darkColors.page))

      await openAppearanceSettings(page)
      await expect(appearance(page).getByRole('radio', { name: 'Match system' })).toBeChecked()
      await appearance(page).getByText('Light', { exact: true }).click()

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      expect(await pageBackground(page)).toBe(rgb(lightColors.page))
      await expect(page.locator('meta[name="theme-color"][media*="dark"]')).toHaveAttribute(
        'content',
        themeColors.light.theme
      )

      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    })
  })

  test('each color theme has a card drawn in its own colors, and a click applies it', async ({ page }) => {
    await openAppearanceSettings(page)

    for (const family of themeFamilies) {
      const card = appearance(page).getByTestId(`theme-card-${family}`)
      // The miniature shows its theme whatever theme the page is in.
      const preview = card.getByTestId('theme-preview')
      await expect(preview).toHaveAttribute('data-theme', themeOf(family, 'light'))
      expect(await preview.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(
        rgb(themePalettes[themeOf(family, 'light')].surface)
      )

      await card.click()

      await expect(card.getByRole('radio')).toBeChecked()
      await expect(page.locator('html')).toHaveAttribute('data-theme', themeOf(family, 'light'))
      expect(await pageBackground(page)).toBe(rgb(themePalettes[themeOf(family, 'light')].page))
      await expect(page.locator('meta[name="theme-color"][media*="light"]')).toHaveAttribute(
        'content',
        themeColors[themeOf(family, 'light')].theme
      )
    }
  })

  test('the theme picker is a pair of radio groups driven from the keyboard', async ({ page }) => {
    await openAppearanceSettings(page)
    await expect(appearance(page).getByRole('group', { name: 'Color theme' })).toBeVisible()
    await expect(appearance(page).getByRole('group', { name: 'Light or dark' })).toBeVisible()

    await appearance(page).getByRole('radio', { name: 'Calepin' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(appearance(page).getByRole('radio', { name: 'Graphite' })).toBeChecked()
    await page.keyboard.press('ArrowRight')

    await expect(appearance(page).getByRole('radio', { name: 'Nord' })).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')

    await page.keyboard.press('Tab')
    await expect(appearance(page).getByRole('radio', { name: 'Match system' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')

    await expect(appearance(page).getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-dark')
    expect(await pageBackground(page)).toBe(rgb(nordDarkColors.page))
  })

  test('"Match system" shows the light and the dark halves of the chosen color theme', async ({ page }) => {
    await openAppearanceSettings(page)
    await appearance(page).getByText('Solarized', { exact: true }).click()

    const halves = appearance(page).getByTestId('theme-mode-system').getByTestId('theme-preview')

    await expect(halves).toHaveCount(2)
    await expect(halves.nth(0)).toHaveAttribute('data-theme', 'solarized-light')
    await expect(halves.nth(1)).toHaveAttribute('data-theme', 'solarized-dark')
  })

  test('the next color theme command of the palette walks every theme', async ({ page }) => {
    for (const family of [...themeFamilies.slice(1), themeFamilies[0]]) {
      const palette = page.getByRole('dialog', { name: 'Command palette' })
      const search = palette.getByRole('combobox')
      // A key pressed while the previous palette finishes closing is lost: try again.
      await expect(async () => {
        if (!(await palette.isVisible())) await page.keyboard.press('ControlOrMeta+k')
        await expect(search).toBeFocused({ timeout: 1_000 })
      }).toPass()
      await search.fill('>next color theme')
      await expect(palette.getByRole('option').first()).toContainText('Switch to the next color theme')
      await page.keyboard.press('Enter')
      await expect(palette).toBeHidden()
      await expect(page.locator('html')).toHaveAttribute('data-theme', themeOf(family ?? 'calepin', 'light'))
    }
  })
})

test.describe('for the account', () => {
  /** Signs up, confirms the address from the e-mail and follows the link into the app. */
  async function signUpAndVerify(page: Page, prefix: string): Promise<string> {
    const fresh = await signUp(page, prefix)
    await page.goto(await waitForMailLink(fresh, '/verify-email'))
    await expect(page.getByText('Your email address is confirmed.')).toBeVisible()
    await page.getByRole('link', { name: 'Continue' }).click()
    return fresh
  }

  const step = (page: Page) => page.getByTestId('welcome-step')

  test('a new account picks its theme on first entry; the choice follows the account', async ({
    page,
    browser,
  }) => {
    const fresh = await signUpAndVerify(page, 'theme-step')

    await expect(page).toHaveURL('/welcome')
    await expect(step(page).getByRole('heading', { name: 'Make it yours' })).toBeVisible()
    await expect(step(page).getByRole('radio', { name: 'Calepin' })).toBeChecked()
    await expect(step(page).getByRole('radio', { name: 'Match system' })).toBeChecked()

    // A click applies the theme at once, before "Next".
    await step(page).getByText('Nord', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')
    expect(await pageBackground(page)).toBe(rgb(nordLightColors.page))
    await expect(step(page).getByRole('radio', { name: 'Nord' })).toBeChecked()

    const recorded = page.waitForResponse(
      (response) => response.url().endsWith('/api/account') && response.ok()
    )
    await step(page).getByRole('button', { name: 'Next' }).click()
    await recorded

    await expect(page).toHaveURL('/')
    await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')

    // A full reload: the theme is still there and the step does not come back.
    await page.reload()
    await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
    await expect(page).toHaveURL('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')
    expect(await pageBackground(page)).toBe(rgb(nordLightColors.page))
    await page.goto('/welcome')
    await expect(page).toHaveURL('/')

    // Another device (empty storage): the account brings its theme, without the step.
    const context = await browser.newContext()
    const other = await context.newPage()
    await signIn(other, fresh, { goto: true })
    await expect(other).toHaveURL('/')
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'nord-light')
    await context.close()
  })

  test('skipping the theme step keeps Calepin following the system, once and for all', async ({ page }) => {
    await signUpAndVerify(page, 'theme-skip')
    await expect(step(page)).toBeVisible()
    await step(page).getByText('Gruvbox', { exact: true }).click()
    await step(page).getByText('Dark', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'gruvbox-dark')

    await step(page).getByRole('button', { name: 'Skip' }).click()

    await expect(page).toHaveURL('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await pageBackground(page)).toBe(rgb(lightColors.page))

    await page.reload()
    await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
    await expect(page).toHaveURL('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test('a theme picked in the settings reaches another device of the account', async ({ page, browser }) => {
    const fresh = await signUp(page, 'theme-sync')
    await openAppearanceSettings(page)
    const recorded = page.waitForResponse(
      (response) => response.url().endsWith('/api/account') && response.ok()
    )
    await appearance(page).getByText('Solarized', { exact: true }).click()
    await recorded
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'solarized-light')

    const context = await browser.newContext()
    const other = await context.newPage()
    await signIn(other, fresh, { goto: true })

    await expect(other.locator('html')).toHaveAttribute('data-theme', 'solarized-light')
    expect(await pageBackground(other)).toBe(rgb(solarizedLightColors.page))
    await context.close()
  })

  /** The live updates channel is open: what is signalled from now on arrives. */
  const subscribed = (page: Page) =>
    page.waitForResponse((response) => response.url().includes('/__transmit/subscribe') && response.ok())

  test('a theme picked on a device shows on the other open ones without a reload, light or dark staying their own', async ({
    page,
    browser,
  }) => {
    const fresh = await signUp(page, 'theme-live')
    const context = await browser.newContext()
    const other = await context.newPage()
    const listening = subscribed(other)
    await signIn(other, fresh, { goto: true })
    await listening
    await openAppearanceSettings(other)
    await appearance(other).getByText('Dark', { exact: true }).click()
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark')

    await openAppearanceSettings(page)
    await appearance(page).getByText('Solarized', { exact: true }).click()

    await expect(other.locator('html')).toHaveAttribute('data-theme', 'solarized-dark')
    await expect(appearance(other).getByRole('radio', { name: 'Solarized' })).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'solarized-light')

    // And the other way round, kept after a reload.
    await appearance(other).getByText('Nord', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-light')
    await context.close()
  })

  test('a theme picked in a tab shows in the other tabs, recorded once, even without live updates', async ({
    page,
  }) => {
    await signUp(page, 'theme-tabs')
    const tab = await page.context().newPage()
    await tab.route('**/__transmit/**', (route) => route.abort())
    await tab.goto('/')
    await expect(tab.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
    const recordings: string[] = []
    page.context().on('request', (request) => {
      if (request.url().endsWith('/api/account')) recordings.push(request.postData() ?? '')
    })
    await openAppearanceSettings(page)
    const recorded = page.waitForResponse(
      (response) => response.url().endsWith('/api/account') && response.ok()
    )

    await appearance(page).getByText('Gruvbox', { exact: true }).click()

    await expect(tab.locator('html')).toHaveAttribute('data-theme', 'gruvbox-light')
    await recorded
    expect(recordings).toEqual([JSON.stringify({ theme: 'gruvbox' })])
  })
})
