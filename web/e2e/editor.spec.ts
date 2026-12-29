import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'editor')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')
const noteList = (page: Page) => page.getByTestId('note-list')

async function createNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
}

/** Waits for the autosave (it saves after a typing pause), reloads and opens the note again. */
async function reopen(page: Page, title: string): Promise<void> {
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
}

/** Types text as-is, without auto-closing brackets or continuing lists. */
async function write(page: Page, text: string): Promise<void> {
  await page.keyboard.insertText(text)
}

test('renders code, math, diagrams and tasks, and keeps the body and mode after a reload', async ({
  page,
}) => {
  await createNote(page, 'Rendering')
  await write(
    page,
    '# Plan\n\n- [ ] buy milk\n\n```ts\nconst answer = 42\n```\n\n$$\nE = mc^2\n$$\n\n```mermaid\ngraph TD\n  A --> B\n```\n'
  )

  await page.keyboard.press('ControlOrMeta+e')
  await expect(content(page)).toBeHidden()
  await expect(preview(page).getByRole('heading', { name: 'Plan' })).toBeVisible()
  await expect(preview(page).locator('.code-block figcaption')).toContainText('ts')
  await expect(preview(page).locator('.code-block code [class^="syntax-"]').first()).toBeVisible()
  await expect(preview(page).locator('.katex').first()).toBeVisible()
  await expect(preview(page).locator('.diagram-canvas svg')).toBeVisible()

  await preview(page).getByRole('checkbox').click()
  await expect(preview(page).getByRole('checkbox')).toBeChecked()
  await reopen(page, 'Rendering')

  await expect(preview(page).getByRole('checkbox')).toBeChecked()
  await page.getByRole('button', { name: 'Editor only' }).click()
  await expect(content(page)).toContainText('- [x] buy milk')
})

test('side by side mode and formatting from the floating toolbar', async ({ page }) => {
  await createNote(page, 'Formatting')
  await write(page, 'make this bold')
  await page.keyboard.press('Shift+Home')
  await panel(page).getByTestId('selection-toolbar').getByRole('button', { name: 'Bold' }).click()
  await expect(content(page)).toHaveText('**make this bold**')

  await page.keyboard.press('ControlOrMeta+p')
  await expect(content(page)).toBeVisible()
  await expect(preview(page).locator('strong')).toHaveText('make this bold')

  await reopen(page, 'Formatting')
  await expect(page.getByRole('button', { name: 'Side by side' })).toHaveAttribute('aria-pressed', 'true')
  await expect(preview(page).locator('strong')).toHaveText('make this bold')
})

test('side by side, a wide table scrolls in its pane and leaves the editor its half', async ({ page }) => {
  await createNote(page, 'Wide table')
  const table = [' a long column |', ' --- |', ' some words |']
    .map((cell) => `|${cell.repeat(20)}`)
    .join('\n')
  await write(page, table)
  await page.keyboard.press('ControlOrMeta+p')

  await expect(preview(page).getByRole('table')).toBeVisible()
  const paneWidth = async (pane: Locator) => (await pane.boundingBox())?.width ?? 0
  const editorWidth = await paneWidth(panel(page).getByTestId('note-editor'))
  expect(Math.abs(editorWidth - (await paneWidth(preview(page))))).toBeLessThan(5)
  expect(
    await preview(page)
      .getByRole('table')
      .evaluate((element) => element.scrollWidth - element.clientWidth)
  ).toBeGreaterThan(0)
})

test('reaches the formatting toolbar from the keyboard', async ({ page }) => {
  await createNote(page, 'Keyboard')
  await write(page, 'slanted')
  await page.keyboard.press('Shift+Home')

  await page.keyboard.press('Alt+F10')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Italic' })).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(content(page)).toHaveText('*slanted*')
  await reopen(page, 'Keyboard')
  await expect(content(page)).toHaveText('*slanted*')
})

test('slash commands and the table toolbar', async ({ page }) => {
  await createNote(page, 'Commands')
  await page.keyboard.type('/Head')
  await page.getByRole('option', { name: /Heading 2/ }).click()
  await write(page, 'Numbers\n\n| a | b |\n| - | - |\n| 1 | 2 |')

  await panel(page).getByTestId('table-toolbar').getByRole('button', { name: 'Add a row below' }).click()
  await panel(page).getByTestId('table-toolbar').getByRole('button', { name: 'Tidy the table' }).click()

  await expect(content(page)).toContainText('## Numbers')
  await expect(content(page)).toContainText('| 1   | 2   |')
  await reopen(page, 'Commands')
  await expect(content(page)).toContainText('## Numbers')
  await expect(content(page).locator('.cm-line')).toHaveCount(6)
})

test('numbers the list written under a code block that holds another fence', async ({ page }) => {
  await createNote(page, 'Fences and lists')
  await write(page, '`````\n~~~\n`````\n\n1. one\n2. three')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')

  await page.keyboard.press('Enter')
  await page.keyboard.type('two')

  const lines = content(page).locator('.cm-line')
  await expect(lines.filter({ hasText: /one|two|three/ })).toHaveText(['1. one', '2. two', '3. three'])
  await reopen(page, 'Fences and lists')
  await expect(lines.filter({ hasText: /one|two|three/ })).toHaveText(['1. one', '2. two', '3. three'])
})

test('leaves the code of a deeply nested item alone while its list is numbered', async ({ page }) => {
  await createNote(page, 'Nested code')
  const code = ['```', '- [ ] sample in code', '5. x', '9. y', '```']
    .map((line) => `       ${line}`)
    .join('\n')
  await write(page, `- [ ] sample of the note\n\n1. a\n   - b\n     - c\n\n${code}\n2. two\n3. four`)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')

  await page.keyboard.press('Enter')
  await page.keyboard.type('three')

  const lines = content(page)
    .locator('.cm-line')
    .filter({ hasText: /x|y|two|three|four/ })
  const expected = ['       5. x', '       9. y', '2. two', '3. three', '4. four']
  await expect(lines).toHaveText(expected)
  await reopen(page, 'Nested code')
  await expect(lines).toHaveText(expected)
  // The task written in the code is not offered as one of the note.
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('dialog').getByRole('combobox').fill('@sample')
  await expect(page.getByRole('dialog').getByRole('option')).toHaveText(/sample of the note/)
})

test('a nested list keeps its numbers across a blank line', async ({ page }) => {
  await createNote(page, 'Loose list')
  await write(page, '1. a\n   1. one\n\n   1. two\n   1. four')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')

  await page.keyboard.press('Enter')
  await page.keyboard.type('three')

  const items = content(page)
    .locator('.cm-line')
    .filter({ hasText: /one|two|three|four/ })
  const expected = ['   1. one', '   2. two', '   3. three', '   4. four']
  await expect(items).toHaveText(expected)
  await reopen(page, 'Loose list')
  await expect(items).toHaveText(expected)
})

test('a [[ link creates and opens the linked note, which opens again from the preview', async ({ page }) => {
  await createNote(page, 'Index')
  await page.keyboard.type('See [[Shopping')
  await page.getByRole('option', { name: /Create the note “Shopping”/ }).click()

  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Shopping')
  await page.getByRole('button', { name: 'Previous note' }).click()
  await expect(content(page)).toContainText('See [Shopping](calepin://note/')

  await reopen(page, 'Index')
  await page.keyboard.press('ControlOrMeta+e')
  await preview(page).getByRole('link', { name: 'Shopping' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('Shopping')
})

test('distraction-free mode hides the sidebar and the list', async ({ page }) => {
  await createNote(page, 'Focus')
  await page.keyboard.press('ControlOrMeta+Shift+d')
  await expect(page.getByRole('navigation', { name: 'Sidebar' })).toBeHidden()
  await expect(noteList(page)).toBeHidden()

  await page.getByRole('button', { name: 'Distraction-free mode', pressed: true }).click()
  await expect(page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible()
})

test('note and editor shortcuts do nothing on the settings page', async ({ page }) => {
  const title = `Shortcut guard ${Date.now()}`
  await createNote(page, title)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByTestId('settings-page')).toBeVisible()

  await page.keyboard.press('ControlOrMeta+Shift+d')
  await page.keyboard.press('ControlOrMeta+d')

  await expect(page.getByTestId('page-header')).toBeVisible()
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await page.reload()
  await expect(noteList(page).getByRole('button', { name: title })).toHaveCount(1)
  await expect(page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible()
})
