import { expect, test } from '@playwright/test'
import { signIn, signUp } from './session'
import { expectPushed } from './synced'

/**
 * A new device knows none of the account's notebooks until its first sync ends:
 * a notebook created sooner took the first place instead of the last (issue #485).
 */
test('a notebook created during the first sync of a device goes after those of the account', async ({
  page,
  browser,
}) => {
  const first = await browser.newPage()
  const email = await signUp(first, 'notebook-first-sync')
  await first.close()
  let answer = () => {}
  const answered = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/api/sync/pull*', async (route) => {
    await answered
    await route.continue()
  })
  const tree = page.getByRole('tree', { name: 'Notebooks' })
  const names = tree.getByRole('treeitem')
  await signIn(page, email, { goto: true })

  await page.getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill('Travel')
  const create = dialog.getByRole('button', { name: 'Create' })
  await expect(create).toBeDisabled()
  await expect(dialog.getByRole('status')).toHaveText(
    'Loading your notebooks. You can create this one right after.'
  )
  await expect(names).toHaveCount(0)
  answer()
  await create.click()

  await expect(dialog).toBeHidden()
  await expect(names).toHaveText([/^Inbox/, /^Travel/])
  await expectPushed(page)
  await page.reload()
  await expect(names).toHaveText([/^Inbox/, /^Travel/])
})
