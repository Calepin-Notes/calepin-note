import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { codePalettes, themeNames, themePalettes } from '@calepin/shared/brand'
import { settledColors } from './contrast'
import { signUp } from './session'

/** Code blocks take the colors of each theme, readable on their own background (issue #129). */

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

const code = [
  '```ts',
  '// a comment',
  'export class Note {',
  "  title: string = 'text'",
  '  read(id: number) { return this.find(id, 42) }',
  '}',
  '```',
  '',
  '```diff',
  '-old',
  '+new',
  '```',
]
// A block inside an alert sits on a tint: it keeps its own background.
const note = [...code, '', '> [!CAUTION]', ...code.map((line) => `> ${line}`), ''].join('\n')

/** Words of the code blocks under 4.5:1. */
async function unreadable(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .include('.code-block')
    .withRules(['color-contrast'])
    .analyze()
  return results.violations.flatMap(({ nodes }) => nodes.map(({ html }) => html.slice(0, 90)))
}

test('a code block follows the theme without a new render, every word readable', async ({ page }) => {
  test.slow()
  await signUp(page, 'code-colors')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Code')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(note)
  await expect(panel).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Code' }).click()
  await page.keyboard.press('ControlOrMeta+p')

  const block = panel.locator('.code-block').first()
  const word = (role: string) => panel.locator(`.syntax-${role}`).first()
  await expect(word('inserted')).toBeVisible()
  await expect(word('keyword')).toBeVisible()

  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    await expect(block, theme).toHaveCSS('background-color', rgb(themePalettes[theme].surface))
    for (const role of ['keyword', 'string', 'constant', 'function', 'type', 'comment'] as const) {
      await expect(word(role), `${theme} ${role}`).toHaveCSS('color', rgb(codePalettes[theme][role]))
    }
    await expect(word('deleted'), theme).toHaveCSS('color', rgb(themePalettes[theme].danger))
    expect(await unreadable(page), theme).toEqual([])
  }
})

test('a highlighted block numbers its own lines only, also after a reload', async ({ page }) => {
  await signUp(page, 'code-lines')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Lines')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText('```ts\nconst first = 1\nconst second = 2\n```\n')
  await expect(panel).toHaveAttribute('data-saved', 'true')
  await page.keyboard.press('ControlOrMeta+p')

  const lines = panel.locator('.code-block .line')
  await expect(panel.locator('.syntax-keyword').first()).toBeVisible()
  await expect(lines).toHaveText(['const first = 1', 'const second = 2'])

  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Lines' }).click()
  await expect(panel.locator('.syntax-keyword').first()).toBeVisible()
  await expect(lines).toHaveText(['const first = 1', 'const second = 2'])
})

test('a block that a busy device left without colors gets them a moment later', async ({ page }) => {
  // Shiki gives up on a line after 500 ms: while `slow`, each reading of the clock takes 600 ms.
  await page.addInitScript(() => {
    const now = Date.now.bind(Date)
    let late = 0
    Date.now = () => now() + (document.documentElement.dataset.slow ? (late += 600) : late)
  })
  await signUp(page, 'code-slow')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Slow')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText('```ts\nexport class Note {}\n```\n')
  await expect(panel).toHaveAttribute('data-saved', 'true')

  await page.evaluate(() => (document.documentElement.dataset.slow = 'true'))
  await page.keyboard.press('ControlOrMeta+p')
  await expect(panel.locator('.code-block .line')).toHaveText(['export class Note {}'])
  await expect(panel.locator('.syntax-keyword')).toHaveCount(0)
  await page.evaluate(() => delete document.documentElement.dataset.slow)

  // Nothing is typed nor opened again.
  await expect(panel.locator('.syntax-keyword').first()).toBeVisible()
  await expect(panel.locator('.code-block .line')).toHaveText(['export class Note {}'])
})

test('a huge line in a block stays plain without holding the page, the other lines have their colors', async ({
  page,
}) => {
  await signUp(page, 'code-long-line')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Long')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(`\`\`\`markdown\n# Title\n**bold** ${'*a _b '.repeat(3_000)}\n# End\n\`\`\`\n`)
  await expect(panel).toHaveAttribute('data-saved', 'true')

  await page.keyboard.press('ControlOrMeta+p')
  const lines = panel.locator('.code-block .line')
  await expect(lines).toHaveCount(3)
  await expect(lines.nth(2).locator('[class^="syntax-"]').first()).toBeVisible()
  await expect(lines.nth(1).locator('[class^="syntax-"]')).toHaveCount(0)

  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Long' }).click()
  await expect(lines.nth(0).locator('[class^="syntax-"]').first()).toBeVisible()
  await expect(lines.nth(1)).toContainText('**bold** *a _b *a _b')
})
