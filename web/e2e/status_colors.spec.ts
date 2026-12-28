import { expect, test, type Page } from '@playwright/test'
import { themeNames, themePalettes } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** Errors and destructive actions have their own color, whatever the accent of the theme (issue #296). */

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

async function showTheme(page: Page, theme: string): Promise<void> {
  await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
  await settledColors(page)
}

test('an error alert is drawn in the danger color, readable in every theme', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('nobody@example.test')
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()

  for (const theme of themeNames) {
    await showTheme(page, theme)
    await expect(alert).toHaveCSS('border-top-color', rgb(themePalettes[theme].danger))
    await expect(alert.locator('svg')).toHaveCSS('color', rgb(themePalettes[theme].danger))
    expect(await drawnContrast(alert, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
    expect(await drawnContrast(alert.locator('svg'), { property: 'color' }), theme).toBeGreaterThanOrEqual(3)
  }
})

test('a destructive menu item keeps the danger color under the cursor, in every theme', async ({ page }) => {
  await signUp(page, 'status-menu')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('button', { name: 'Note actions' }).click()
  const remove = page.getByRole('menuitem', { name: 'Move to trash' })
  await remove.hover()

  for (const theme of themeNames) {
    await showTheme(page, theme)
    await expect(remove).toHaveCSS('color', rgb(themePalettes[theme].danger))
    expect(await drawnContrast(remove, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
  }
})
