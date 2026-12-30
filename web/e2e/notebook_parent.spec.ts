import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'notebook-parent')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const unique = () => String(Date.now()).slice(-6)
const parentField = (dialog: Locator) => dialog.getByRole('button', { name: /^Inside/ })
const search = (dialog: Locator) => dialog.getByRole('combobox', { name: 'Inside' })

async function openDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await expect(dialog).toBeVisible()
  return dialog
}

test('the parent notebook is found by typing, from the keyboard only', async ({ page }) => {
  const name = `Projects ${unique()}`
  const dialog = await openDialog(page)
  await dialog.getByLabel('Name').fill(name)
  await parentField(dialog).focus()

  // Escape closes the list, not the dialog, and gives the focus back.
  await page.keyboard.press('Enter')
  await expect(search(dialog)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(search(dialog)).toBeHidden()
  await expect(dialog).toBeVisible()
  await expect(parentField(dialog)).toBeFocused()

  // Enter picks the notebook without sending the form.
  await page.keyboard.press('Enter')
  await search(dialog).pressSequentially('inb')
  await expect(dialog.getByRole('option')).not.toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(parentField(dialog)).toContainText('Inbox')
  await expect(parentField(dialog)).toBeFocused()

  // Tab goes on within the dialog.
  await page.keyboard.press('Tab')
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()

  await page.reload()
  const tree = page.getByTestId('notebook-tree')
  await tree.getByRole('button', { name: 'Expand Inbox' }).click()
  await expect(tree.getByRole('treeitem', { name: new RegExp(`^${name}`) })).toHaveAttribute(
    'aria-level',
    '2'
  )
})

for (const viewport of [
  { width: 1280, height: 480 },
  { width: 390, height: 664 },
]) {
  test(`the list of parents is never cut by the dialog, ${viewport.width} px wide`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const dialog = await openDialog(page)
    await parentField(dialog).click()

    const list = dialog.getByRole('listbox', { name: 'Inside' })
    await expect(list).toBeInViewport({ ratio: 1 })
    await expect(search(dialog)).toBeInViewport({ ratio: 1 })
    await list.getByRole('option', { name: 'Inbox', exact: true }).click()
    await expect(parentField(dialog)).toContainText('Inbox')
  })
}
