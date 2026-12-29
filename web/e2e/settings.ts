import type { Page } from '@playwright/test'

/**
 * Opens a tab of the settings (issue #235) the way a user does: the
 * sidebar's Settings link, then the tab's link.
 */
export async function openSettingsTab(page: Page, tab: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: tab }).click()
}

/** Opens the display options of the open note, from its actions menu. */
export async function openDisplayOptions(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Note actions/ }).click()
  await page.getByRole('menuitem', { name: 'Display options' }).click()
}
