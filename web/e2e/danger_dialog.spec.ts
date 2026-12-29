import { expect, test } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'
import { openSettingsTab } from './settings'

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

test('an assistant prompt is deleted after a confirmation that names it (issue #368)', async ({ page }) => {
  await signUp(page, 'danger-prompt')
  await openSettingsTab(page, 'AI and agents')
  await page
    .getByRole('checkbox', { name: /assistant/i })
    .first()
    .check()
  const prompts = page.getByTestId('assistant-prompts')
  await prompts.getByRole('button', { name: 'New prompt' }).click()
  await prompts.getByLabel('Name').fill('Translate')
  await prompts.getByLabel('Instruction').fill('Translate into English.')
  await prompts.getByRole('button', { name: 'Save' }).click()

  await prompts.getByRole('button', { name: 'Delete Translate' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete this prompt?' })
  await expect(dialog).toContainText('“Translate”')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(prompts.getByTestId('assistant-prompt-row')).toHaveCount(1)

  await prompts.getByRole('button', { name: 'Delete Translate' }).click()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(prompts.getByTestId('assistant-prompt-row')).toHaveCount(0)
  await page.reload()
  await expect(prompts.getByText('No prompt of your own yet.')).toBeVisible()
})

test('deleting a tag is confirmed by a danger button, in a text that names it (issue #368)', async ({
  page,
}) => {
  await signUp(page, 'danger-tag')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const tags = page.getByTestId('note-panel').getByRole('combobox', { name: 'Tags' })
  await tags.fill('draft')
  await tags.press('Enter')
  await page.getByRole('button', { name: 'Actions for tag draft' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit tag' })

  await dialog.getByRole('button', { name: 'Delete tag' }).click()

  await expect(dialog.getByRole('alert')).toContainText('“draft”')
  const confirm = dialog.getByRole('button', { name: 'Delete', exact: true })
  expect(await drawnContrast(confirm, { property: 'color' })).toBeGreaterThanOrEqual(4.5)
  await confirm.click()
  await expect(page.getByRole('button', { name: 'Actions for tag draft' })).toBeHidden()
})
