import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'

/** The sync error card floats over the page: what is being typed does not move (issue #327). */

const syncTimeout = { timeout: 20_000 }
const content = (page: Page) => page.getByTestId('note-panel').getByRole('textbox', { name: 'Content' })
const problem = (page: Page) => page.getByTestId('sync-problem')

/** The server answers every sync request with an error. */
async function breakSync(page: Page): Promise<void> {
  await page.route('**/api/sync/**', (route) => route.fulfill({ status: 500, json: {} }))
}

async function expectSteadyEditor(page: Page): Promise<void> {
  await content(page).click()
  await page.keyboard.insertText('First words')
  const before = await content(page).boundingBox()

  await breakSync(page)
  await page.keyboard.insertText(' and more')
  await expect(problem(page)).toContainText('The server is not responding properly.', syncTimeout)

  expect(await content(page).boundingBox()).toEqual(before)
  await expect(content(page)).toBeFocused()
  await page.keyboard.insertText(' without a jump')
  await expect(content(page)).toHaveText('First words and more without a jump')

  await page.unroute('**/api/sync/**')
  await problem(page).getByRole('button', { name: 'Retry' }).click()
  await expect(problem(page)).toBeHidden(syncTimeout)
  // Back in the text: on a phone, the edit bar only shows while typing.
  await content(page).click()
  expect(await content(page).boundingBox()).toEqual(before)
}

async function newNote(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await expect(content(page)).toBeVisible()
}

test('the editor keeps its position when the server error shows and goes', async ({ page }) => {
  await signUp(page, 'sync-problem')
  await newNote(page)

  await expectSteadyEditor(page)
})

test('the server error can be hidden, the sync status still says it', async ({ page }) => {
  await signUp(page, 'sync-problem-hide')
  await newNote(page)
  await breakSync(page)
  await content(page).click()
  await page.keyboard.insertText('Kept on this device')
  await expect(problem(page)).toBeVisible(syncTimeout)

  await problem(page).getByRole('button', { name: 'Hide this message' }).click()

  await expect(problem(page)).toBeHidden()
  await expect(page.getByTestId('sync-state')).toHaveText('Sync error')
})

test('a note window keeps its editor in place too', async ({ page }) => {
  await signUp(page, 'sync-problem-window')
  await page.goto('/note-window')
  await expect(content(page)).toBeVisible()

  await expectSteadyEditor(page)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the editor keeps its position, and the card leaves the "New note" button free', async ({ page }) => {
    await signUp(page, 'sync-problem-phone')
    await newNote(page)
    await expectSteadyEditor(page)

    await breakSync(page)
    await page.keyboard.insertText('!')
    await expect(problem(page)).toBeVisible(syncTimeout)
    await page.getByRole('button', { name: 'Back to notes' }).click()

    // A real click: it fails when something covers the button.
    await newNote(page)
  })
})
