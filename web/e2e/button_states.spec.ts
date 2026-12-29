import { expect, test } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** A button at work shows it, and a quiet button stays readable (issue #303). */

test('a button at work shows a spinner in the place of its label, without changing size', async ({
  page,
}) => {
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/api/auth/login', async (route) => {
    await held
    await route.fulfill({ status: 500, json: {} })
  })
  await page.goto('/login')
  await page.getByLabel('Email').fill('nobody@example.test')
  await page.getByLabel('Password').fill('not the password')
  const submit = page.getByRole('button', { name: 'Sign in' })
  const idle = await submit.boundingBox()

  await submit.click()

  const spinner = submit.getByTestId('button-spinner').locator('svg')
  await expect(spinner).toBeVisible()
  await expect(submit).toHaveAttribute('aria-busy', 'true')
  expect(await submit.boundingBox()).toEqual(idle)
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    expect(await drawnContrast(spinner, { property: 'color' }), theme).toBeGreaterThanOrEqual(3)
  }

  answer()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(spinner).toBeHidden()
})

test('the quiet button that clears a selection is readable in every theme', async ({ page }) => {
  await signUp(page, 'quiet-button')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-list').getByRole('checkbox').first().check()
  const clear = page.getByRole('button', { name: 'Clear selection' })

  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    expect(await drawnContrast(clear, { property: 'color' }), theme).toBeGreaterThanOrEqual(4.5)
  }
  await clear.click()

  await expect(page.getByTestId('bulk-bar')).toBeHidden()
})
