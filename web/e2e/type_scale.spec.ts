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
  await expectTitle(page.getByRole('heading', { level: 1 }), '32px')

  await signUp(page, 'type-scale')
  await openSettingsTab(page, 'Account')

  await expectTitle(page.getByRole('heading', { level: 1, name: 'Settings' }), '18px')
  await expectTitle(page.getByRole('heading', { level: 2 }).first(), '16px')
  await expectTitle(page.getByRole('heading', { level: 3 }).first(), '14px')
  await expect(page.locator('body')).toHaveCSS('font-size', '14px')
  await expect(page.locator('body')).toHaveCSS('line-height', /^20(\.\d+)?px$/)
})

/** Size, weight and first family of a text, as drawn. */
const look = (text: Locator) =>
  text.evaluate((element) => {
    const { fontSize, fontWeight, fontFamily } = getComputedStyle(element)
    return `${fontSize} ${fontWeight} ${fontFamily.split(',')[0]?.replaceAll('"', '')}`
  })

for (const width of [1280, 834]) {
  test(`the notes screen tells its levels apart, ${width} px wide (issue #311)`, async ({ page }) => {
    await signUp(page, 'type-scale')
    // After the sign-up: a narrow window would open with the sidebar folded.
    await page.setViewportSize({ width, height: 800 })
    const rows = page.getByTestId('note-list').locator('[data-note-open]')
    const title = page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' })
    for (const name of ['First', 'Second']) {
      await page.getByRole('button', { name: 'New note', exact: true }).click()
      // The new note is open: the previous one keeps its title.
      await expect(title).toHaveValue('')
      await title.fill(name)
      await expect(rows.filter({ hasText: name })).toBeVisible()
    }

    // The open note, the list, then its rows: smaller and lighter each time.
    await expectTitle(title, '24px')
    await expectTitle(page.getByTestId('list-title'), '16px')
    expect(await look(rows.filter({ hasText: 'Second' }))).toBe('14px 600 Inter')
    expect(await look(rows.filter({ hasText: 'First' }))).toBe('14px 500 Inter')

    // Section headers, entries and counters of the sidebar.
    const sidebar = page.getByTestId('sidebar-column')
    await expectTitle(sidebar.getByRole('heading', { name: 'Status' }), '14px')
    const entry = sidebar.getByRole('button', { name: /^Active/ })
    expect(await look(entry)).toBe('14px 400 Inter')
    expect(await look(entry.getByTestId('sidebar-count'))).toBe('12px 400 JetBrains Mono')
  })
}
