import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { playNativeSide } from './desktop_app'
import { signUp } from './session'

/** Keyboard of a section a plugin adds to the sidebar (issue #436). */
const manifest = {
  id: 'snippets',
  name: 'Snippets',
  version: '1.0.0',
  description: null,
  author: null,
  main: 'index.js',
  styles: null,
  minAppVersion: null,
}
const plugin = `export default function activate(api) {
  api.ui.addSidebarSection({
    id: 'snippets',
    title: 'Snippets',
    items: () => ['Date', 'Separator', 'Task', 'Time'].map((label) => ({ id: label, label })),
    choose: (id) => api.ui.notify('Chosen: ' + id),
  })
}`

const sidebar = (page: Page) => page.getByTestId('sidebar-column')

test('a section of a plugin is one tab stop, moved with the arrows and typed letters', async ({ page }) => {
  await page.route('**/userfiles/plugins/snippets/index.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: plugin })
  )
  await playNativeSide(page, { plugins_list: [{ state: 'on', manifest, fingerprint: 'abc' }] })
  await signUp(page, 'plugin-sidebar')
  // The plugins are read when the app starts.
  await page.reload()
  const list = sidebar(page).getByRole('list', { name: 'Snippets' })
  const entry = (name: string) => list.getByRole('button', { name, exact: true })
  await expect(list.getByRole('listitem')).toHaveCount(4)

  await sidebar(page).getByRole('button', { name: 'Snippets', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(entry('Date')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(entry('Date')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(entry('Separator')).toBeFocused()
  await page.keyboard.press('End')
  await expect(entry('Time')).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.type('ti')
  await expect(entry('Time')).toBeFocused()
  expect(await violations(page)).toEqual([])
  await page.keyboard.press('Enter')
  await expect(page.getByText('Chosen: Time')).toBeVisible()

  await page.keyboard.press('Tab')
  await expect(list.locator(':focus')).toHaveCount(0)
  await page.keyboard.press('Shift+Tab')
  await expect(entry('Time')).toBeFocused()
})
