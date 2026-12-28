import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { themeNames } from '@calepin/shared/brand'
import { settledColors } from './contrast'
import { signUp } from './session'

/** Every surface of a note a link can sit on (issue #299). */
const note = [
  'A [link](https://example.test) on the page, <mark>marked with a [link](https://example.test)</mark>,',
  '[<mark>marked</mark>](https://example.test) and [`code`](https://example.test).',
  '',
  '| [Head](https://example.test) | b |',
  '| - | - |',
  '| [cell](https://example.test) | 2 |',
  '',
  ...['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'].flatMap((kind) => [
    `> [!${kind}]`,
    '> See [this](https://example.test).',
    '',
  ]),
  '```js',
  'const answer = 42',
  '```',
  '',
].join('\n')

/** Texts under 4.5:1 inside `selector`, in every theme. */
async function lowContrast(page: Page, selector: string): Promise<string[]> {
  const found: string[] = []
  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    const results = await new AxeBuilder({ page })
      .include(selector)
      // The syntax colors of code blocks (Shiki) are another matter: issue #129.
      .exclude('.code-block pre')
      .withRules(['color-contrast'])
      .analyze()
    for (const node of results.violations.flatMap((violation) => violation.nodes)) {
      const ratio = /contrast of ([\d.]+)/.exec(node.failureSummary ?? '')?.[1]
      found.push(`${theme} ${ratio}: ${node.html.slice(0, 90)}`)
    }
  }
  return found
}

test('links and accent text of a note are readable on every surface, in every theme', async ({ page }) => {
  test.slow()
  await signUp(page, 'accent-note')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Accents')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(note)
  await expect(panel).toHaveAttribute('data-saved', 'true')
  expect(await lowContrast(page, '.cm-content')).toEqual([])

  // The words found by the editor's search are highlighted.
  await page.keyboard.press('ControlOrMeta+f')
  await expect(panel.locator('.cm-search [main-field]')).toBeFocused()
  await page.keyboard.type('example')
  await expect(panel.locator('.cm-searchMatch').first()).toBeVisible()
  expect(await lowContrast(page, '.cm-content')).toEqual([])
  await page.keyboard.press('Escape')

  await page.keyboard.press('ControlOrMeta+p')
  await expect(panel.locator('.markdown-preview .markdown-alert')).toHaveCount(5)
  await expect(panel.locator('.markdown-preview mark a')).toBeVisible()

  expect(await lowContrast(page, '.markdown-preview')).toEqual([])
})

test('accent text of menus and of the palette is readable on the row under the cursor, in every theme', async ({
  page,
}) => {
  test.slow()
  await signUp(page, 'accent-rows')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('button', { name: 'Note actions' }).click()
  const remove = page.getByRole('menuitem', { name: 'Move to trash' })
  await remove.focus()
  expect(await lowContrast(page, '[role=menu]')).toEqual([])
  await page.keyboard.press('Escape')

  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await palette.getByRole('combobox').fill('>theme')
  await expect(palette.locator('[aria-selected=true] mark').first()).toBeVisible()
  expect(await lowContrast(page, '[role=listbox]')).toEqual([])
})
