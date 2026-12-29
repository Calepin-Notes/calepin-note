import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

/** One look for field labels, sidebar section headers and selects (issue #312). */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'fields')
  await page.close()
})

const panel = (page: Page) => page.getByTestId('note-panel')
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })

/** The computed values of some properties of an element. */
async function styles(locator: Locator, properties: readonly string[]): Promise<string[]> {
  return locator.evaluate((element, names) => {
    const style = getComputedStyle(element)
    return names.map((name) => style.getPropertyValue(name))
  }, properties)
}

const textStyle = ['font-family', 'font-size', 'font-weight', 'line-height', 'color'] as const
const controlStyle = [
  'font-size',
  'color',
  'height',
  'padding-left',
  'background-color',
  'border-top-color',
  'border-top-width',
  'border-radius',
] as const

/** The labels of the three fields look alike. */
async function expectSameLabels(page: Page): Promise<void> {
  const label = (name: string) => panel(page).getByText(name, { exact: true })
  const expected = await styles(label('Notebook'), textStyle)
  expect(await styles(label('Status'), textStyle)).toEqual(expected)
  expect(await styles(label('Tags'), textStyle)).toEqual(expected)
}

/** The notebook and the status of the open note look alike, arrow included. */
async function expectSameFields(page: Page): Promise<void> {
  const notebook = panel(page).getByRole('button', { name: /^Notebook/ })
  const status = panel(page).getByRole('combobox', { name: 'Status' })
  expect(await styles(status, controlStyle)).toEqual(await styles(notebook, controlStyle))
  await expect(status).toHaveCSS('appearance', 'none')

  const arrowInset = async (control: Locator, arrow: Locator) => {
    const [box, icon] = [await control.boundingBox(), await arrow.boundingBox()]
    return box && icon ? Math.round(box.x + box.width - icon.x - icon.width) : Number.NaN
  }
  const statusArrow = status.locator('xpath=following-sibling::*[local-name()="svg"]')
  expect(
    Math.abs((await arrowInset(status, statusArrow)) - (await arrowInset(notebook, notebook.locator('svg'))))
  ).toBeLessThanOrEqual(1)
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test.describe(`on a ${viewport.width} px wide screen`, () => {
    test.use({ viewport })

    test('the fields of a note and the sidebar headers each share one style', async ({ page }) => {
      await signIn(page, email, { goto: true })
      await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
      await page.getByRole('button', { name: 'New note', exact: true }).click()
      await expect(panel(page)).toBeVisible()

      await expectSameFields(page)

      const header = (name: string) =>
        sidebar(page).getByRole('heading', { name, exact: true }).getByRole('button')
      const notebooks = header('Notebooks')
      await expect(notebooks.locator('svg')).toBeVisible()
      const expected = await styles(notebooks, textStyle)
      const edge = (await notebooks.boundingBox())?.x
      for (const other of ['Status', 'Tags', 'AI agents'].map(header)) {
        await expect(other.locator('svg')).toBeVisible()
        expect(await styles(other, textStyle)).toEqual(expected)
        expect((await other.boundingBox())?.x).toBe(edge)
      }
    })
  })
}

test('the notebooks fold from their header, stay folded after a reload and unfold for a new one', async ({
  page,
}) => {
  await signIn(page, email, { goto: true })
  const tree = page.getByTestId('notebook-tree')
  await expect(tree.getByText('Inbox')).toBeVisible()
  const header = sidebar(page).getByRole('button', { name: 'Notebooks', exact: true })

  await header.click()
  await expect(tree).toBeHidden()
  await page.reload()
  await expect(header).toHaveAttribute('aria-expanded', 'false')
  await expect(tree).toBeHidden()

  await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill('Ideas')
  await dialog.getByRole('button', { name: 'Create' }).click()

  await expect(tree.getByText('Ideas')).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the fields share one style and keep their touch size', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').click()
    await page.getByRole('button', { name: 'New note', exact: true }).click()
    await panel(page)
      .getByRole('button', { name: /^Details/ })
      .click()

    const status = panel(page).getByRole('combobox', { name: 'Status' })
    await expect(status).toBeVisible()
    const box = await status.boundingBox()
    expect(box?.height).toBe(44)
    expect(box?.width).toBe(179)
    await expectSameLabels(page)
    await expectSameFields(page)
  })
})
