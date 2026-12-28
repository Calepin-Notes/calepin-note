import { expect, test } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

test('the placeholders share one color, readable in every theme (issue #324)', async ({ page }) => {
  await signUp(page, 'placeholder')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  const fields = [
    page.getByTestId('note-search').getByRole('textbox'),
    panel.getByRole('textbox', { name: 'Title' }),
    panel.getByPlaceholder('Add a tag'),
  ]
  for (const field of fields) await expect(field).toBeVisible()

  const failing: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const colors = new Set<string>()
    for (const field of fields) {
      colors.add(await field.evaluate((node) => getComputedStyle(node, '::placeholder').color))
      const ratio = await drawnContrast(field, { property: 'color', pseudo: '::placeholder' })
      if (ratio < 4.5) failing.push(`${theme}: ${ratio.toFixed(2)}`)
    }
    expect(colors.size, theme).toBe(1)
  }
  expect(failing).toEqual([])
})
