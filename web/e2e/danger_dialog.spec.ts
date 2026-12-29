import { expect, test } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

test('the button confirming a deletion is a readable danger button in every theme (issue #319)', async ({
  page,
}) => {
  await signUp(page, 'danger')
  await page.getByRole('button', { name: 'New notebook' }).click()
  const creation = page.getByRole('dialog', { name: 'New notebook' })
  await creation.getByLabel('Name').fill('Recipes')
  await creation.getByRole('button', { name: 'Create' }).click()
  await page.getByRole('button', { name: 'Actions for Recipes' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()

  const dialog = page.getByRole('dialog', { name: 'Delete this notebook?' })
  await expect(dialog).toContainText('“Recipes”')
  const confirm = dialog.getByRole('button', { name: 'Delete' })
  const failing: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const [fill, danger, accent] = await confirm.evaluate((button) => {
      const probe = document.createElement('i')
      button.append(probe)
      const resolved = ['--color-danger', '--color-accent-strong'].map((token) => {
        probe.style.backgroundColor = `var(${token})`
        return getComputedStyle(probe).backgroundColor
      })
      probe.remove()
      return [getComputedStyle(button).backgroundColor, ...resolved]
    })
    expect(fill, theme).toBe(danger)
    expect(fill, theme).not.toBe(accent)
    const ratio = await drawnContrast(confirm, { property: 'color' })
    if (ratio < 4.5) failing.push(`${theme}: ${ratio.toFixed(2)}`)
  }
  expect(failing).toEqual([])

  await confirm.click()
  await expect(page.getByTestId('notebook-tree').getByText('Recipes')).toBeHidden()
  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect(page.getByTestId('notebook-tree').getByText('Recipes')).toBeHidden()
})
