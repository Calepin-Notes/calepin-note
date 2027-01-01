import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { nativeCalls, playNativeSide } from './desktop_app'
import { signUp } from './session'

/**
 * Desktop app installed from the `.deb` (issue #284): the native side found
 * a newer version, the notes screen says so. Any other installation gets
 * `null` from it.
 */
const deb = 'https://github.com/Calepin-Notes/calepin-releases/releases/latest/download/Calepin-Notes-Linux.deb'
const notice = (page: Page) => page.getByTestId('package-update-notice')

/** Opens the notes screen with the native side answering `version`. */
async function openNotes(page: Page, version: string | null) {
  await playNativeSide(page, { available_package: version })
  await signUp(page, 'desktop-update')
}

test('a newer .deb is announced, its link opens in the browser, and closing the notice lasts', async ({
  page,
}) => {
  await openNotes(page, '99.1.0')
  await expect(notice(page)).toContainText('Calepin Notes 99.1.0 is available')
  expect(await violations(page)).toEqual([])

  await notice(page).getByRole('link', { name: 'Download the .deb' }).click()
  await expect
    .poll(() => nativeCalls(page, 'plugin:opener|open_url'))
    .toEqual([expect.objectContaining({ url: deb })])
  await expect(notice(page)).toContainText('quit Calepin Notes and open it again')

  await notice(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(notice(page)).toBeEmpty()

  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
  await expect.poll(async () => (await nativeCalls(page, 'available_package')).length).toBeGreaterThan(0)
  await expect(notice(page)).toBeEmpty()
})

test('an installation that updates itself shows nothing', async ({ page }) => {
  await openNotes(page, null)

  await expect.poll(async () => (await nativeCalls(page, 'available_package')).length).toBeGreaterThan(0)
  await expect(notice(page)).toBeEmpty()
})
