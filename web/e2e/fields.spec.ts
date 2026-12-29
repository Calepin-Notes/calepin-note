import { expect, test, type Page } from '@playwright/test'
import { themeNames, themePalettes } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

async function showTheme(page: Page, theme: string): Promise<void> {
  await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
  await settledColors(page)
}

test('a focused field and an invalid field do not look alike, in every theme (issue #316)', async ({
  page,
}) => {
  await page.goto('/register')
  const email = page.getByLabel('Email')
  const password = page.getByLabel('Password')
  await email.fill('someone@example.test')
  await password.fill('short')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(password).toHaveAttribute('aria-invalid', 'true')
  await email.focus()

  // Focus: the ring, around a border at rest. Error: border, icon and message in the danger color.
  const message = page.locator(`[id="${await password.getAttribute('aria-describedby')}"]`)
  await expect(message.locator('svg')).toBeVisible()
  await expect(email).toHaveCSS('outline-style', 'solid')
  await expect(password).toHaveCSS('outline-style', 'none')
  for (const theme of themeNames) {
    await showTheme(page, theme)
    expect(await drawnContrast(email, { property: 'border-top-color' }), theme).toBeGreaterThanOrEqual(3)
    await expect(email).not.toHaveCSS('border-top-color', rgb(themePalettes[theme].danger))
    await expect(password).toHaveCSS('border-top-color', rgb(themePalettes[theme].danger))
    await expect(message).toHaveCSS('color', rgb(themePalettes[theme].danger))
    expect(await drawnContrast(password, { property: 'border-top-color' }), theme).toBeGreaterThanOrEqual(3)
    expect(await drawnContrast(message, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
  }

  // The invalid field keeps its danger border under the focus ring.
  await password.focus()
  await expect(password).toHaveCSS('outline-style', 'solid')
  await showTheme(page, 'light')
  await expect(password).toHaveCSS('border-top-color', rgb(themePalettes.light.danger))
})

test('the search fields show the focus ring around the whole field', async ({ page }) => {
  await signUp(page, 'field-focus')

  const search = page.getByTestId('note-search').getByRole('textbox')
  const field = search.locator('xpath=..')
  await search.focus()
  await expect(field).toHaveCSS('outline-style', 'solid')
  await expect(field).toHaveCSS('outline-width', '2px')

  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await expect(palette.getByRole('combobox')).toBeFocused()
  await expect(palette.getByRole('combobox').locator('xpath=..')).toHaveCSS('outline-style', 'solid')
})
