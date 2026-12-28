import { expect, test, type Page } from '@playwright/test'
import { contrastRatio } from '@calepin/shared'
import { themeNames } from '@calepin/shared/brand'
import { settledColors } from './contrast'
import { signUp } from './session'

const handles = [
  { name: 'Resize sidebar', column: 'sidebar-column', next: 'list-column' },
  { name: 'Resize note list', column: 'list-column', next: 'editor-column' },
]

const grip = (page: Page, name: string) => page.getByRole('separator', { name }).getByTestId('column-grip')

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  if (!box) throw new Error(`${testId} is not on screen`)
  return box
}

async function gripCenter(page: Page, name: string) {
  const box = await grip(page, name).boundingBox()
  if (!box) throw new Error(`the grip of "${name}" is not on screen`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Background of an element as `#rrggbb`: the theme's colors are all opaque. */
async function backgroundOf(page: Page, selector: string): Promise<string> {
  return page.locator(selector).evaluate((node) => {
    const channels = getComputedStyle(node).backgroundColor.match(/\d+/g) ?? []
    return `#${channels.map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`
  })
}

test('drags the grips to resize the columns, kept after a reload', async ({ page }) => {
  await signUp(page, 'column-resize')

  for (const { name, column } of handles) {
    const before = await boxOf(page, column)
    const editor = await boxOf(page, 'editor-column')
    const start = await gripCenter(page, name)

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 60, start.y, { steps: 5 })
    await page.mouse.up()

    await expect.poll(async () => (await boxOf(page, column)).width).toBe(before.width + 60)
    expect((await boxOf(page, 'editor-column')).width).toBe(editor.width - 60)
  }

  const widths = await Promise.all(handles.map(async ({ column }) => (await boxOf(page, column)).width))
  await page.reload()
  for (const [index, { column }] of handles.entries()) {
    await expect.poll(async () => (await boxOf(page, column)).width).toBe(widths[index])
  }
})

test('the grips stand out on both columns, in every theme', async ({ page }) => {
  await signUp(page, 'column-grip')
  const failing: string[] = []

  for (const theme of themeNames) {
    await page.evaluate((name) => (document.documentElement.dataset.theme = name), theme)
    await settledColors(page)
    for (const { name, column, next } of handles) {
      const color = await backgroundOf(page, `[aria-label="${name}"] [data-testid="column-grip"]`)
      for (const side of [column, next]) {
        const ratio = contrastRatio(color, await backgroundOf(page, `[data-testid="${side}"]`))
        if (ratio < 3) failing.push(`${theme}, ${name}, ${side}: ${ratio.toFixed(2)}`)
      }
    }
  }

  expect(failing).toEqual([])
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1180, height: 820 } })

  test('the grip takes a finger 44px wide and high, the rest of the line does not', async ({ page }) => {
    await signUp(page, 'column-touch')

    for (const { name } of handles) {
      const center = await gripCenter(page, name)
      const reaches = (dx: number, dy: number) =>
        page.evaluate(
          ([x, y, label]) =>
            document.elementFromPoint(x, y)?.closest('[role="separator"]')?.getAttribute('aria-label') ===
            label,
          [center.x + dx, center.y + dy, name] as const
        )

      for (const [dx, dy] of [
        [-21, 0],
        [21, 0],
        [0, -21],
        [0, 21],
        [-21, -21],
        [21, 21],
      ] as const) {
        expect(await reaches(dx, dy), `${name} at ${dx}, ${dy}`).toBe(true)
      }
      expect(await reaches(21, 60)).toBe(false)
    }
  })
})
