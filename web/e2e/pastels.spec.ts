import { expect, test } from '@playwright/test'
import { themeNames, themePalettes, type PastelToken } from '@calepin/shared/brand'
import type { NoteStatus } from '@calepin/shared'
import { drawnContrast, settledColors } from './contrast'
import { seedNotes } from './seed'
import { signUp } from './session'

/** The four classification pastels, as drawn on the badges of the note list, in every theme (issue #300). */

const badges = [
  { status: 'active', label: 'Active', pastel: 'mint' },
  { status: 'on_hold', label: 'On hold', pastel: 'sun' },
  { status: 'completed', label: 'Completed', pastel: 'lavender' },
  { status: 'dropped', label: 'Dropped', pastel: 'rose' },
] as const satisfies readonly { status: NoteStatus; label: string; pastel: PastelToken }[]

/** `#RRGGBB` as the browser reports a computed color. */
function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

test('the four statuses take the four pastels, with readable text, in every theme', async ({ page }) => {
  await signUp(page, 'pastels')
  const now = new Date().toISOString()
  await seedNotes(
    page,
    'Projects',
    badges.map(({ status, label }) => ({ title: `Note ${label}`, body: '', updatedAt: now, status }))
  )
  await page.reload()
  const list = page.getByTestId('note-list')
  const badgeOf = (label: string) =>
    list
      .getByTestId('note-item')
      .filter({ hasText: `Note ${label}` })
      .locator('.rounded-pill')
      .filter({ hasText: label })
  await expect(badgeOf('Dropped')).toBeVisible()

  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    for (const { label, pastel } of badges) {
      const badge = badgeOf(label)
      await expect(badge, `${theme} ${label}`).toHaveCSS(
        'background-color',
        rgb(themePalettes[theme][pastel])
      )
      expect(await drawnContrast(badge, { property: 'color' }), `${theme} ${label}`).toBeGreaterThanOrEqual(
        4.5
      )
    }
  }
})
