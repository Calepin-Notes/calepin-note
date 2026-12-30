import { expect, test } from '@playwright/test'
import { violations } from './axe'
import { signUp } from './session'

/**
 * The guides of the Help page on a phone (issue #374): the lines fit the
 * screen, and a table wider than it scrolls in place.
 */
test('on a phone, the text of the guides fits the screen and their tables scroll in place', async ({
  page,
}) => {
  await signUp(page, 'help-guide')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/help')
  const guides = page.getByTestId('help-guide')
  await expect(guides).toHaveCount(2)

  for (const guide of await guides.all()) {
    const cardRight = await guide.evaluate(
      (element) => element.closest('section')?.getBoundingClientRect().right ?? Infinity
    )
    expect(cardRight).toBeLessThanOrEqual(390)
    // Every first-level block (paragraph, list, table, code) stays inside its card.
    const overflowing = await guide.evaluate(
      (element, right) =>
        [...element.children]
          .filter((block) => block.getBoundingClientRect().right > right)
          .map((block) => `${block.tagName}: ${block.textContent?.slice(0, 40)}`),
      cardRight
    )
    expect(overflowing).toEqual([])
  }

  // The long lines of code scroll in place too, from the keyboard.
  expect(await violations(page)).toEqual([])
  const wide = await guides
    .locator('pre')
    .evaluateAll((blocks) => blocks.findIndex((block) => block.scrollWidth > block.clientWidth))
  const code = guides.locator('pre').nth(wide)
  await code.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => code.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)

  // The tables of the guides fit once their cells wrap: one long word makes this one wider than the screen.
  const table = guides.getByRole('table').first()
  await table
    .getByRole('cell')
    .first()
    .evaluate((cell) => (cell.textContent = 'w'.repeat(80)))
  expect(await table.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(390)
  await table.evaluate((element) => element.scrollTo({ left: 40 }))
  expect(await table.evaluate((element) => element.scrollLeft)).toBe(40)
})

test('the guides are in the language of the interface, French after a reload too', async ({ page }) => {
  await signUp(page, 'help-french')
  const title = (name: string) => page.getByRole('heading', { name, level: 2 })
  await page.goto('/help')
  await expect(title('Plan with your agent')).toBeVisible()
  await expect(title('One place for the context of your projects')).toBeVisible()

  await page.goto('/settings/account')
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.request().method() === 'PATCH'
  )
  await page.getByTestId('account-language').getByLabel('Language').selectOption('fr')
  expect((await recorded).ok()).toBe(true)
  await page.goto('/help')

  await expect(title('Planifier avec votre agent')).toBeVisible()
  await expect(title('Un seul endroit pour le contexte de vos projets')).toBeVisible()
  await page.reload()
  await expect(title('Planifier avec votre agent')).toBeVisible()
  await expect(title('Plan with your agent')).toHaveCount(0)
})
