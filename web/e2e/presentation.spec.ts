import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'

/**
 * Presentation mode (SPEC §8.10, issue #110): a note shown as slides cut at
 * its `#` and `##` headings. Cmd/Ctrl+Shift+P only exists in the desktop
 * build; here the page is opened on its route, as that command does. The
 * note is written in a note window (`/note-window`), whose route gives its id.
 */

const panel = (page: Page) => page.getByTestId('note-panel')
const presentation = (page: Page) => page.getByTestId('presentation')
const slide = (page: Page) => page.getByTestId('presentation-slide')
const counter = (page: Page) => page.getByTestId('presentation-counter')

async function writeNote(page: Page, title: string, body: string): Promise<string> {
  await page.goto('/note-window')
  await expect(page).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(body)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  return page.url().split('/').pop() ?? ''
}

test('a note is presented slide by slide, stays on its slide after a reload and Escape goes back to it', async ({
  page,
}) => {
  await signUp(page, 'presentation')
  const id = await writeNote(
    page,
    'Kick-off',
    '# Welcome\n\nHello all\n\n## Agenda\n\n- Budget\n\n# Thanks\n'
  )

  await page.goto(`/present/${id}`)
  await expect(presentation(page)).toBeVisible()
  await expect(slide(page).getByRole('heading', { name: 'Welcome' })).toBeVisible()
  await expect(counter(page)).toHaveText('1 / 3')
  await expect(presentation(page)).toContainText('Kick-off')

  await page.keyboard.press('ArrowRight')
  await expect(slide(page).getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await expect(slide(page).getByRole('heading', { name: 'Welcome' })).toHaveCount(0)
  await expect(counter(page)).toHaveText('2 / 3')

  // The note comes back from the local database, on the same slide.
  await page.reload()
  await expect(slide(page).getByRole('heading', { name: 'Agenda' })).toBeVisible()
  await expect(counter(page)).toHaveText('2 / 3')

  await page.getByRole('button', { name: 'Next slide' }).click()
  await expect(slide(page).getByRole('heading', { name: 'Thanks' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next slide' })).toBeDisabled()

  await page.keyboard.press('Escape')
  await expect(presentation(page)).toHaveCount(0)
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Kick-off')
})
