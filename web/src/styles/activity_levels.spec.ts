// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { contrastRatio, themeNames, themePalettes } from '@calepin/shared'

/**
 * Contrast of the activity heatmap (`.activity-cell` in main.css) in the
 * twelve themes. The brief asks 3:1 of a shape that tells something: the ring
 * of an active day holds it. The five fills cannot be 3:1 apart from each
 * other; they stay in order, each a visible step from the one before, and the
 * day under the cursor or the focus is always spelled out.
 */
const css = readFileSync(new URL('./main.css', import.meta.url), 'utf8')
const fills = [...css.matchAll(/--activity-fill: (\d+)%/g)].map(([, share]) => Number(share) / 100)

/** `color-mix(in srgb, first share, second)`. */
function mix(first: string, second: string, share: number): string {
  const channel = (hex: string, start: number) => parseInt(hex.slice(start, start + 2), 16)
  const mixed = [1, 3, 5].map((start) =>
    Math.round(channel(first, start) * share + channel(second, start) * (1 - share))
      .toString(16)
      .padStart(2, '0')
  )
  return `#${mixed.join('')}`
}

test('the grid has four fills, fuller and fuller', () => {
  expect(fills).toHaveLength(4)
  expect(fills).toEqual([...fills].sort((a, b) => a - b))
})

describe.each(themeNames)('%s theme', (theme) => {
  const palette = themePalettes[theme]
  const levels = fills.map((share) => mix(palette['accent-strong'], palette.surface, share))

  test('an active day is told from an empty one by its ring, at 3:1', () => {
    for (const background of [palette.surface, palette['surface-muted']]) {
      expect(contrastRatio(palette['accent-strong'], background)).toBeGreaterThanOrEqual(3)
    }
  })

  test('each level is a visible step from the one before', () => {
    const steps = levels.slice(1).map((level, index) => contrastRatio(level, levels[index] ?? ''))

    expect(Math.min(...steps)).toBeGreaterThanOrEqual(1.4)
  })
})
