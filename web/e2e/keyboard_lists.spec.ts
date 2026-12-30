import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'
import { signUp } from './session'

/**
 * Keyboard of the lists, the notebook tree and the diagrams (issue #53):
 * one tab stop per list, arrows that stop at the ends, names typed in the
 * lists and the tree, diagrams moved without a mouse.
 */
const sidebar = (page: Page) => page.getByTestId('sidebar-column')
const tree = (page: Page) => page.getByRole('tree', { name: 'Notebooks' })
const treeItem = (page: Page, name: string) =>
  tree(page).getByRole('treeitem', { name: new RegExp(`^${name}\\b`) })
const panel = (page: Page) => page.getByTestId('note-panel')

async function createNotebook(page: Page, name: string, parent?: string): Promise<void> {
  if (parent) {
    await sidebar(page)
      .getByRole('button', { name: `Actions for ${parent}` })
      .click()
    await page.getByRole('menuitem', { name: 'New subnotebook' }).click()
  } else await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

async function writeNote(page: Page, title: string, body = ''): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  if (body) await page.keyboard.insertText(body)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

test('the statuses and the tags are one tab stop each, moved with the arrows', async ({ page }) => {
  await signUp(page, 'keyboard-lists')
  await writeNote(page, 'Tagged')
  for (const tag of ['ideas', 'work']) {
    await panel(page).getByRole('combobox', { name: 'Tags' }).fill(tag)
    await page.keyboard.press('Enter')
  }
  const statuses = sidebar(page).getByRole('list', { name: 'Status' })
  const tags = sidebar(page).getByRole('list', { name: 'Tags' })
  await expect(tags.getByRole('listitem')).toHaveCount(2)

  await sidebar(page).getByRole('button', { name: 'Status', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(statuses.getByRole('button', { name: /^Active/ })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(statuses.getByRole('button', { name: /^Active/ })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('list-title')).toHaveText('On hold')
  await page.keyboard.press('Tab')
  await expect(sidebar(page).getByRole('button', { name: 'Tags', exact: true })).toBeFocused()

  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(tags.getByRole('button', { name: /^ideas/ })).toBeFocused()
  await page.keyboard.press('End')
  await expect(tags.getByRole('button', { name: /^work/ })).toBeFocused()
  await page.keyboard.type('i')
  await expect(tags.getByRole('button', { name: /^ideas/ })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(tags.getByRole('button', { name: /^work/ })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(tags.getByRole('button', { name: 'Actions for tag work' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(tags.locator(':focus')).toHaveCount(0)
  expect(await violations(page)).toEqual([])
})

test('typing a name goes to its notebook, and * opens every notebook of the level', async ({ page }) => {
  await signUp(page, 'keyboard-tree')
  await createNotebook(page, 'Garden')
  await createNotebook(page, 'Roses', 'Garden')
  await createNotebook(page, 'Groceries')
  await createNotebook(page, 'Fruits', 'Groceries')
  const all = tree(page).getByRole('treeitem')
  for (const name of ['Garden', 'Groceries']) {
    await treeItem(page, name).focus()
    await page.keyboard.press('ArrowLeft')
  }
  await expect(all).toHaveCount(3)
  const title = await page.getByTestId('list-title').textContent()

  // `g a` is also the shortcut of "All notes": a notebook's name comes first here.
  await treeItem(page, 'Inbox').focus()
  await page.keyboard.type('ga')
  await expect(treeItem(page, 'Garden')).toBeFocused()
  await expect(page.getByTestId('list-title')).toHaveText(title ?? '')
  await page.keyboard.type('*')

  await expect(all).toHaveCount(5)
  await expect(treeItem(page, 'Garden')).toBeFocused()
  await page.reload()
  await expect(treeItem(page, 'Fruits')).toBeVisible()
  await expect(treeItem(page, 'Roses')).toBeVisible()
})

test('the arrows stop at the ends of the note list, as in the tree', async ({ page }) => {
  await signUp(page, 'keyboard-ends')
  await writeNote(page, 'First')
  await writeNote(page, 'Second')
  const rows = page.getByTestId('note-list').locator('[data-note-open]')
  await expect(rows).toHaveCount(2)
  await rows.first().focus()

  await page.keyboard.press('ArrowUp')
  await expect(rows.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows.last()).toBeFocused()
  await page.keyboard.press('ArrowDown')

  await expect(rows.last()).toBeFocused()
})

const diagram = '```mermaid\ngraph TD\n  A --> B\n```\n'

test('a diagram of the preview moves and zooms from the keyboard', async ({ page }) => {
  await signUp(page, 'keyboard-diagram')
  await writeNote(page, 'Flow', diagram)
  await page.keyboard.press('ControlOrMeta+p')
  const area = panel(page).getByRole('group', { name: /^Diagram: arrow keys to move/ })
  const canvas = area.locator('.diagram-canvas')
  await expect(canvas.locator('svg')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Full screen' }).focus()
  await page.keyboard.press('Tab')
  await expect(area).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('+')
  await expect(canvas).toHaveCSS('transform', 'matrix(1.25, 0, 0, 1.25, -40, 0)')
  await page.keyboard.press('0')
  await expect(canvas).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')

  expect(await violations(page)).toEqual([])
})

test('in a presentation, only a diagram reached with Tab takes the arrows from the slides', async ({
  page,
}) => {
  await signUp(page, 'keyboard-slides')
  await page.goto('/note-window')
  await expect(page).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(`# One\n\n${diagram}\n# Two\n`)
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.goto(page.url().replace('/note-window/', '/present/'))
  const area = page.getByRole('group', { name: /^Diagram/ })
  const counter = page.getByTestId('presentation-counter')
  await expect(area.locator('svg')).toBeVisible()

  await page.getByRole('button', { name: 'Full screen' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  await expect(area.locator('.diagram-canvas')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, -40, 0)')
  await expect(counter).toHaveText('1 / 2')

  await area.blur()
  await area.click()
  await page.keyboard.press('ArrowRight')
  await expect(counter).toHaveText('2 / 2')
})
