import { expect, test } from '@playwright/test'
import { signUp } from './session'

/**
 * A second tag typed while the first one is being written on the device
 * (issue #438). The typing runs in the page, one task after Enter: the
 * driver's own delays would hide the race most of the time.
 */
test('a tag typed right after another one is kept', async ({ page }) => {
  await signUp(page, 'tags-in-a-row')
  const panel = page.getByTestId('note-panel')
  const tags = page.getByTestId('note-tags').getByRole('listitem')
  const field = panel.getByRole('combobox', { name: 'Tags' })
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel.getByRole('textbox', { name: 'Title' }).fill('Tagged')
  await expect(panel).toHaveAttribute('data-saved', 'true')

  await field.fill('ideas')
  await field.evaluate(async (input: HTMLInputElement) => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    input.select()
    document.execCommand('insertText', false, 'work')
  })
  await expect(tags).toHaveText(['#ideas'])
  await expect(field).toHaveValue('work')
  await field.press('Enter')

  await expect(tags).toHaveText(['#ideas', '#work'])
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Tagged' }).click()
  await expect(tags).toHaveText(['#ideas', '#work'])
})
