import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * Settings split into tabs by topic (issue #235): each tab has its own
 * address, kept on reload and through the browser history; old links to a
 * section's anchor land on the tab holding it.
 */
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Settings sections' })

test('the settings open on the account tab and switch to another tab', async ({ page }) => {
  await signUp(page, 'settings-tabs')

  await openSettingsTab(page, 'Account')
  await expect(page).toHaveURL(/\/settings\/account$/)
  await expect(page.getByRole('heading', { name: 'Security', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Storage and offline' })).toHaveCount(0)

  await tabs(page).getByRole('link', { name: 'Notes' }).click()

  await expect(page).toHaveURL(/\/settings\/notes$/)
  await expect(page.getByRole('heading', { name: 'Storage and offline' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Security', exact: true })).toHaveCount(0)
})

test('a tab stays open after a reload and the back button returns to the previous one', async ({ page }) => {
  await signUp(page, 'settings-tabs-history')
  await openSettingsTab(page, 'Appearance')
  await tabs(page).getByRole('link', { name: 'AI and agents' }).click()
  await expect(page.getByRole('heading', { name: 'AI assistant' })).toBeVisible()

  await page.reload()
  await expect(tabs(page).getByRole('link', { name: 'AI and agents' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'AI assistant' })).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/\/settings\/appearance$/)
  await expect(page.getByTestId('appearance-section')).toBeVisible()
})

test('an old link to a settings section opens the tab holding it', async ({ page }) => {
  await signUp(page, 'settings-tabs-anchor')

  await page.goto('/settings#shortcuts')

  await expect(page).toHaveURL(/\/settings\/shortcuts#shortcuts$/)
  await expect(page.getByTestId('shortcuts-section')).toBeVisible()
})

test('the web app has no advanced tab, and its address opens the account tab', async ({ page }) => {
  await signUp(page, 'settings-tabs-web')
  await openSettingsTab(page, 'Account')
  await expect(tabs(page).getByRole('link', { name: 'Advanced' })).toHaveCount(0)

  await page.goto('/settings/advanced')

  await expect(page).toHaveURL(/\/settings\/account$/)
})

test('what was typed in a tab is still there after a visit to another tab', async ({ page }) => {
  await signUp(page, 'settings-tabs-kept')
  await openSettingsTab(page, 'Account')
  await page.getByLabel('New email address').fill('kept@example.test')

  await tabs(page).getByRole('link', { name: 'Appearance' }).click()
  await expect(page.getByTestId('appearance-section')).toBeVisible()
  await tabs(page).getByRole('link', { name: 'Account' }).click()

  await expect(page.getByLabel('New email address')).toHaveValue('kept@example.test')
})
