import { expect, test, type Page } from '@playwright/test'
import { brand } from '@calepin/shared/brand'
import { violations } from './axe'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * Legal pages (SPEC §9): terms, privacy policy and legal notice, reachable
 * signed out from the sign-in and sign-up forms, and from the settings.
 */
const legalPage = (page: Page) => page.getByTestId('legal-page')
const legalLinks = (page: Page) => page.getByRole('navigation', { name: 'Legal information' })

test('a signed-out visitor opens the privacy policy from the sign-in page', async ({ page }) => {
  await page.goto('/login')

  await legalLinks(page).getByRole('link', { name: 'Privacy policy' }).click()

  await expect(page).toHaveURL(/\/legal\/privacy$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await expect(page.getByTestId('legal-provisional')).toHaveCount(0)
  await expect(page.getByRole('article')).toContainText('Hostinger')
  expect(await violations(page)).toEqual([])

  await page.reload()

  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await expect(legalPage(page)).toHaveAttribute('data-state', 'ready')
})

test('the sign-up form links to the terms it asks to accept', async ({ page }) => {
  await page.goto('/register')

  await page.getByTestId('register-consent').getByRole('link', { name: 'terms of use' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible()
  await legalLinks(page).getByRole('link', { name: 'Legal notice' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Legal notice' })).toBeVisible()
  await expect(page.getByRole('link', { name: brand.contactEmail })).toHaveAttribute(
    'href',
    `mailto:${brand.contactEmail}`
  )
})

test('an unknown legal page says it does not exist', async ({ page }) => {
  await page.goto('/legal/cookies')

  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist' })).toBeVisible()
})

test('a signed-in user opens the terms from the settings', async ({ page }) => {
  await signUp(page, 'legal')
  await openSettingsTab(page, 'About')

  await page.getByTestId('settings-legal-links').getByRole('link', { name: 'Terms of use' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the app' }).click()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})
