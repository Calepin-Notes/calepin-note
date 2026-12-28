import { expect, test } from '@playwright/test'
import { alertTokens, themeNames, themePalettes } from '@calepin/shared/brand'
import { drawnContrast, settledColors } from './contrast'
import { signUp } from './session'

/** Each kind of Markdown alert has its own color, in every theme (issue #321). */

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

const kinds = Object.entries(alertTokens)
const note = kinds.flatMap(([kind]) => [`> [!${kind.toUpperCase()}]`, `> About ${kind}.`, '']).join('\n')

test('the five alerts have five colors with a visible bar, in the editor and the preview, in every theme', async ({
  page,
}) => {
  test.slow()
  await signUp(page, 'alert-colors')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const panel = page.getByTestId('note-panel')
  await panel.getByRole('textbox', { name: 'Title' }).fill('Alerts')
  await panel.getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(note)
  await expect(panel).toHaveAttribute('data-saved', 'true')

  for (const prefix of ['.cm-alert-', '.markdown-preview .markdown-alert-']) {
    if (prefix.startsWith('.markdown')) await page.keyboard.press('ControlOrMeta+p')
    await expect(panel.locator(`${prefix}note`).first()).toBeVisible()
    for (const theme of themeNames) {
      await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
      await settledColors(page)
      for (const [kind, token] of kinds) {
        const alert = panel.locator(`${prefix}${kind}`).first()
        await expect(alert, `${theme} ${kind}`).toHaveCSS(
          'border-left-color',
          rgb(themePalettes[theme][token])
        )
        const bar = await drawnContrast(alert, { property: 'border-left-color' })
        expect(bar, `${theme} ${kind}`).toBeGreaterThanOrEqual(3)
      }
    }
  }
})
