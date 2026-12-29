import { expect, test } from '@playwright/test'
import { signUp } from './session'

/**
 * "New note" then a title typed at once, before the note is written on the
 * device (issue #409). Click and typing run in the page, one task apart:
 * the driver's own delays would hide the race most of the time.
 */
test('a title typed right after "New note" lands in the new note', async ({ page }) => {
  await signUp(page, 'typed-at-once')
  const list = page.getByTestId('note-list')
  const newNote = page.getByRole('button', { name: 'New note', exact: true })
  const title = page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' })
  await newNote.click()
  await title.fill('First')
  await expect(list.getByRole('button', { name: 'First' })).toBeVisible()
  const titleField = await title.elementHandle()

  await newNote.evaluate(async (button: HTMLElement, field) => {
    if (!(field instanceof HTMLInputElement)) throw new Error('no title field')
    button.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    field.focus()
    field.select()
    document.execCommand('insertText', false, 'Second')
  }, titleField)

  await expect(title).toHaveValue('Second')
  await expect(list.getByRole('button', { name: 'Second' })).toBeVisible()
  await expect(page.getByTestId('note-panel')).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await expect(list.getByRole('button', { name: 'First' })).toBeVisible()
  await expect(list.getByRole('button', { name: 'Second' })).toBeVisible()
})
