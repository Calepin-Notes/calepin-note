import { expect, test, type Locator } from '@playwright/test'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/** Titles follow four levels, all in Nunito 800, over a 14px interface text (issue #303). */

async function expectTitle(title: Locator, size: string): Promise<void> {
  await expect(title).toHaveCSS('font-size', size)
  await expect(title).toHaveCSS('font-weight', '800')
  await expect(title).toHaveCSS('font-family', /^"?Nunito/)
}

test('titles go down one level at a time, from an account page to a group of settings', async ({ page }) => {
  await page.goto('/login')
  await expectTitle(page.getByRole('heading', { level: 1, name: 'Sign in' }), '32px')

  await signUp(page, 'type-scale')
  await openSettingsTab(page, 'Account')

  await expectTitle(page.getByRole('heading', { level: 1, name: 'Settings' }), '18px')
  await expectTitle(page.getByRole('heading', { level: 2 }).first(), '16px')
  await expectTitle(page.getByRole('heading', { level: 3 }).first(), '14px')
  await expect(page.locator('body')).toHaveCSS('font-size', '14px')
  await expect(page.locator('body')).toHaveCSS('line-height', /^20(\.\d+)?px$/)
})
