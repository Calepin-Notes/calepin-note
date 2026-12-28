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
  await expect(tabs(page).getByRole('link', { name: 'AI and agents' })).toHaveAttribute(
    'aria-current',
    'page'
  )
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

test('the tab links stay in view while a long tab scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await signUp(page, 'settings-tabs-sticky')
  await openSettingsTab(page, 'Notes')
  await expect(page.getByRole('heading', { name: 'Storage and offline' })).toBeVisible()

  await page.getByTestId('settings-page').hover()
  await page.mouse.wheel(0, 5000)

  await expect(page.getByRole('heading', { name: 'Storage and offline' })).not.toBeInViewport()
  await expect(tabs(page).getByRole('link', { name: 'Account' })).toBeInViewport({ ratio: 1 })
  await expect(tabs(page).getByRole('link', { name: 'About' })).toBeInViewport({ ratio: 1 })
})

test('an active button shows the hand cursor, a disabled one does not', async ({ page }) => {
  await signUp(page, 'settings-buttons-cursor')
  await openSettingsTab(page, 'Notes')
  const button = page.getByRole('button', { name: 'Export everything' })
  await expect(button).toHaveCSS('cursor', 'pointer')

  await button.evaluate((element: HTMLButtonElement) => (element.disabled = true))

  await expect(button).toHaveCSS('cursor', 'not-allowed')
})

test('the e-mail banner keeps a gap above the page, even scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await signUp(page, 'settings-banner-gap')
  await openSettingsTab(page, 'Notes')
  await page.getByTestId('settings-page').hover()
  await page.mouse.wheel(0, 5000)

  const banner = page.getByRole('status').filter({ hasText: 'Confirm your email' })
  const bottom = await banner.evaluate((element) => element.getBoundingClientRect().bottom)
  const contentTop = await page
    .getByTestId('settings-page')
    .evaluate((element) => element.getBoundingClientRect().top)

  expect(contentTop - bottom).toBeGreaterThanOrEqual(8)
})
