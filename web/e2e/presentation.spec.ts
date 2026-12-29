import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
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

const more = (page: Page) => page.getByTestId('presentation-more')
const scrollTop = (page: Page) =>
  presentation(page)
    .getByRole('main')
    .evaluate((main) => main.scrollTop)
const paragraphs = Array.from({ length: 40 }, (_, index) => `Point ${index + 1}`).join('\n\n')

test('a slide taller than the screen shows that it continues and scrolls from the keyboard', async ({
  page,
}) => {
  await signUp(page, 'presentation-tall')
  await page.setViewportSize({ width: 1280, height: 800 })
  const id = await writeNote(page, 'Long talk', `# Short\n\nHello\n\n# Tall\n\n${paragraphs}\n\n# End\n`)
  await page.goto(`/present/${id}`)
  await expect(slide(page).getByRole('heading', { name: 'Short' })).toBeVisible()
  await expect(more(page)).toHaveCount(0)

  // Down changes slide when the whole slide is on screen.
  await page.keyboard.press('ArrowDown')
  await expect(counter(page)).toHaveText('2 / 3')
  await expect(more(page)).toBeVisible()
  expect(await violations(page)).toEqual([])
  await expect(slide(page)).toHaveCSS('font-size', '28.8px')

  // The rest is reached with Down, Space or the button, on the same slide.
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(0)
  const afterDown = await scrollTop(page)
  await more(page).click()
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(afterDown)
  await expect(counter(page)).toHaveText('2 / 3')
  await expect(async () => {
    await page.keyboard.press('PageDown')
    await expect(more(page)).toHaveCount(0, { timeout: 200 })
  }).toPass()
  await expect(slide(page).getByText('Point 40')).toBeInViewport()
  await expect(counter(page)).toHaveText('2 / 3')

  // At the end, Down goes on to the next slide; the slide opens again at its top.
  await page.keyboard.press('ArrowDown')
  await expect(counter(page)).toHaveText('3 / 3')
  await page.keyboard.press('ArrowLeft')
  await expect(counter(page)).toHaveText('2 / 3')
  expect(await scrollTop(page)).toBe(0)

  // Right always changes slide, wherever the slide is.
  await page.keyboard.press('ArrowRight')
  await expect(counter(page)).toHaveText('3 / 3')
})

test('the buttons under the slide are 44 px or more', async ({ page }) => {
  await signUp(page, 'presentation-buttons')
  const id = await writeNote(page, 'Buttons', '# One\n\n# Two\n')
  await page.goto(`/present/${id}`)

  const buttons = presentation(page).locator('footer').getByRole('button')
  await expect(buttons).toHaveCount(3)
  for (const button of await buttons.all()) {
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
})
