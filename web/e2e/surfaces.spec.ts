import { expect, test, type Locator, type Page } from '@playwright/test'
import { contrastRatio } from '@calepin/shared'
import { themeNames } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** Columns, fields, hover and selection as drawn on screen, in every theme (issues #298 and #315). */

/** Color behind the text of an element, translucent backgrounds flattened as the browser paints them. */
async function surfaceOf(element: Locator): Promise<string> {
  return element.evaluate((node) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('no 2d canvas')
    const backgrounds: string[] = []
    for (let ancestor: Element | null = node; ancestor; ancestor = ancestor.parentElement) {
      backgrounds.unshift(getComputedStyle(ancestor).backgroundColor)
    }
    backgrounds.forEach((color) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
    })
    const channels = [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
    return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
  })
}

/** Runs a measure in every theme and lists those under the minimum. */
async function under(page: Page, minimum: number, measure: () => Promise<number>): Promise<string[]> {
  const failing: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const ratio = await measure()
    if (ratio < minimum) failing.push(`${theme}: ${ratio.toFixed(2)}`)
  }
  return failing
}

const stepBetween = async (first: Locator, second: Locator) =>
  contrastRatio(await surfaceOf(first), await surfaceOf(second))

test('the three columns, the fields and the rows are told apart in every theme', async ({ page }) => {
  await signUp(page, 'surfaces')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await expect(page.getByTestId('note-panel')).toBeVisible()
  const sidebar = page.getByTestId('sidebar-column')
  const list = page.getByTestId('list-column')
  const editor = page.getByTestId('editor-column')

  expect(await under(page, 1.05, () => stepBetween(sidebar, list))).toEqual([])
  expect(await under(page, 1.05, () => stepBetween(list, editor))).toEqual([])

  const search = page.getByTestId('note-search')
  expect(
    await under(page, 3, () => drawnContrast(search, { property: 'border-top-color', from: 'parent' }))
  ).toEqual([])
  const status = page.getByTestId('note-panel').getByRole('combobox', { name: 'Status' })
  expect(
    await under(page, 3, () => drawnContrast(status, { property: 'border-top-color', from: 'parent' }))
  ).toEqual([])

  const settings = sidebar.getByRole('link', { name: 'Settings' })
  await settings.hover()
  expect(await under(page, 1.07, () => stepBetween(settings, sidebar))).toEqual([])
  const selected = list.getByTestId('note-item').first()
  expect(await under(page, 1.15, () => stepBetween(selected, list))).toEqual([])
})

test('the text selected in the editor shows in every theme', async ({ page }) => {
  await signUp(page, 'selection')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const content = page.getByTestId('note-panel').getByRole('textbox', { name: 'Content' })
  await content.click()
  await page.keyboard.insertText('Selected words')
  await page.keyboard.press('ControlOrMeta+a')
  const selection = page.locator('.cm-selectionBackground').first()
  await expect(selection).toBeVisible()

  expect(await under(page, 1.25, () => stepBetween(selection, page.getByTestId('editor-column')))).toEqual([])
})

test('the page recedes behind a dialog, in light and dark themes', async ({ page }) => {
  await signUp(page, 'veil')
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await expect(palette).toBeVisible()

  const veils: Record<string, string> = {}
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    veils[theme] = await palette.evaluate((node) => getComputedStyle(node, '::backdrop').backgroundColor)
  }

  expect(
    Object.entries(veils).filter(([theme, color]) => !color.includes(/dark$/.test(theme) ? '0.7' : '0.4'))
  ).toEqual([])
})
