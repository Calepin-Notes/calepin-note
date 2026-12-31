import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * The signed-in pages scroll inside the window, never the window itself: a
 * document taller than the window lets it scroll past the page, which hides
 * the header and leaves an empty band at the bottom.
 */
const windowOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)

const contentHeight = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((main) => main.scrollHeight - main.clientHeight)

/** Low enough for every page to be taller than the window. */
const viewport = { width: 1280, height: 400 }

test.use({ viewport })

test('the settings scroll down to the bottom of the window, which stays still', async ({ page }) => {
  await signUp(page, 'page-scroll-settings')
  await openSettingsTab(page, 'Notes')
  const settings = page.getByTestId('settings-page')
  await expect(page.getByTestId('template-gallery').getByTestId('gallery-entry').first()).toBeVisible()
  expect(await contentHeight(page, 'settings-page')).toBeGreaterThan(0)

  await settings.hover()
  await page.mouse.wheel(0, 20_000)
  await expect
    .poll(() => settings.evaluate((main) => main.scrollHeight - main.clientHeight - main.scrollTop))
    .toBeLessThanOrEqual(1)
  // Once the page is at its end, the wheel goes to the window.
  await page.mouse.wheel(0, 20_000)

  expect(await windowOverflow(page)).toBe(0)
  const bottom = await settings.evaluate((main) => main.getBoundingClientRect().bottom)
  expect(Math.round(bottom)).toBe(viewport.height)
})

for (const { path, testId } of [
  { path: '/stats', testId: 'stats-page' },
  { path: '/help', testId: 'help-page' },
]) {
  test(`${path} does not make the window scroll`, async ({ page }) => {
    await signUp(page, `page-scroll${path.replace('/', '-')}`)
    await page.goto(path)
    await expect(page.getByTestId(testId)).toBeVisible()
    await expect.poll(() => contentHeight(page, testId)).toBeGreaterThan(0)

    expect(await windowOverflow(page)).toBe(0)
  })
}

test('the sidebar of the notes scrolls down to its end, the window stays still', async ({ page }) => {
  await signUp(page, 'page-scroll-sidebar')
  const sidebar = page.getByTestId('sidebar-column').getByRole('navigation')
  await expect(sidebar).toBeVisible()
  // Taller than the window, else nothing would show.
  await expect.poll(() => sidebar.evaluate((nav) => nav.scrollHeight - nav.clientHeight)).toBeGreaterThan(0)

  await sidebar.hover()
  await page.mouse.wheel(0, 20_000)
  await expect
    .poll(() => sidebar.evaluate((nav) => nav.scrollHeight - nav.clientHeight - nav.scrollTop))
    .toBeLessThanOrEqual(1)

  expect(await windowOverflow(page)).toBe(0)
})
