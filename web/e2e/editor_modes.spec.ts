import { expect, test, type Locator, type Page } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** The line under a pressed icon button (issue #317), as drawn on screen. */
const lineHeight = (button: Locator) =>
  button.evaluate((node) => {
    const line = getComputedStyle(node, '::after')
    return line.content === 'none' ? 0 : Number.parseFloat(line.height)
  })

/** Themes where the line of `button` is under 3:1 on the button's own fill. */
async function faintLines(page: Page, button: Locator): Promise<string[]> {
  const faint: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const ratio = await drawnContrast(button, { property: 'background-color', pseudo: '::after' })
    if (ratio < 3) faint.push(`${theme}: ${ratio.toFixed(2)}`)
  }
  return faint
}

test('the active editor mode is underlined at 3:1 in every theme, and still after a reload', async ({
  page,
}) => {
  await signUp(page, 'editor-modes')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' }).fill('Modes')
  await expect(page.getByTestId('note-panel')).toHaveAttribute('data-saved', 'true')
  const modes = page.getByRole('group', { name: 'Display mode' }).getByRole('button')
  await expect(modes).toHaveCount(3)

  for (const active of [0, 1, 2]) {
    await modes.nth(active).click()
    for (const index of [0, 1, 2]) {
      await expect(modes.nth(index)).toHaveAttribute('aria-pressed', String(index === active))
      expect(await lineHeight(modes.nth(index))).toBe(index === active ? 2 : 0)
    }
    expect(await faintLines(page, modes.nth(active))).toEqual([])
  }

  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Modes' }).click()
  await expect(modes.nth(2)).toHaveAttribute('aria-pressed', 'true')
  expect(await lineHeight(modes.nth(2))).toBe(2)
})
