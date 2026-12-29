import { expect, test, type Locator, type Page } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** The focus ring as drawn on screen (issue #297): 3:1 on the surface it sits on, in every theme. */
async function expectRingInEveryTheme(page: Page, focused: Locator, drawn: Locator, from: 'self' | 'parent') {
  // A key first: the browser shows the ring to keyboard users only.
  await page.keyboard.press('Tab')
  await focused.focus()
  await expect(drawn).toHaveCSS('outline-style', 'solid')
  const failing: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const ratio = await drawnContrast(drawn, { property: 'outline-color', from })
    if (ratio < 3) failing.push(`${theme}: ${ratio.toFixed(2)}`)
  }
  expect(failing).toEqual([])
}

test('the focus ring stands out on the page, the sidebar and the selected row, in every theme', async ({
  page,
}) => {
  await signUp(page, 'focus-ring')
  const sidebar = page.getByTestId('sidebar-column')

  const onPage = page.getByRole('button', { name: 'New note', exact: true })
  await expect(onPage).toBeEnabled()
  await expectRingInEveryTheme(page, onPage, onPage, 'parent')

  const onSidebar = sidebar.getByRole('button', { name: 'New notebook' })
  await expectRingInEveryTheme(page, onSidebar, onSidebar, 'parent')

  const inbox = page.getByRole('treeitem', { name: /^Inbox\b/ })
  await inbox.getByText('Inbox').click()
  await expect(inbox).toHaveAttribute('aria-selected', 'true')
  // The ring of a tree item is drawn inside its row.
  await expectRingInEveryTheme(page, inbox, inbox.locator('> [data-tree-row]'), 'self')
})
