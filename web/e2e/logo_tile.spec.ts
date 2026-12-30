import { expect, test, type Page } from '@playwright/test'
import { logoTileColor } from '@calepin/shared/brand'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/** Dark Calepin puts the logo on a butter tile, a ground the brief allows the standard version (issue #377). */
let email: string

/** One account for the file (registration is rate limited), signed up on a desktop-sized page. */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    isMobile: false,
    hasTouch: false,
  })
  email = await signUp(page, 'logo-tile')
  await page.close()
})

const tile = (page: Page) => page.getByTestId('logo-tile').filter({ visible: true })
const rgb = `rgb(${[1, 3, 5].map((start) => parseInt(logoTileColor.slice(start, start + 2), 16)).join(', ')})`

/**
 * The startup screens draw the logo too, at the same place: each one that
 * gives way takes its logo away, and a measure begun on it finds nothing
 * (issue #448). Waits for the page that stays.
 */
async function expectStarted(page: Page): Promise<void> {
  // Something of the app is there: before it, no startup screen does not mean the start is over.
  await expect(tile(page)).toHaveCount(1)
  await expect(page.getByTestId('startup-screen')).toHaveCount(0)
  await expect(page.getByTestId('startup-columns')).toHaveCount(0)
}

/** The tile and the drawing in it, measured together: never one before a change of layout and one after. */
function boxes(page: Page): Promise<{ outer: DOMRect; inner: DOMRect }> {
  return tile(page).evaluate((element) => {
    const image = element.querySelector('img')
    if (!image) throw new Error('No logo on the tile')
    return {
      outer: element.getBoundingClientRect().toJSON() as DOMRect,
      inner: image.getBoundingClientRect().toJSON() as DOMRect,
    }
  })
}

/**
 * The tile has its color and leaves about a third of the symbol's height free
 * around the drawing. In the full logo's file (80 units high) the symbol is
 * 52 units high, with 8 units free beside it and 14 above; the symbol's own
 * file has no margin.
 */
async function expectTile(page: Page, version: 'full' | 'symbol'): Promise<void> {
  await expectStarted(page)
  await expect(tile(page)).toHaveCount(1)
  await expect(tile(page)).toHaveCSS('background-color', rgb)
  const image = tile(page).getByRole('img', { name: 'Calepin Notes' })
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0)
  const { outer, inner } = await boxes(page)
  const unit = inner.height / 80
  const file =
    version === 'full'
      ? { symbol: 52 * unit, x: 8 * unit, y: 14 * unit }
      : { symbol: inner.height, x: 0, y: 0 }
  const clear = file.symbol / 3 - 0.1
  expect(inner.x - outer.x + file.x).toBeGreaterThanOrEqual(clear)
  expect(inner.y - outer.y + file.y).toBeGreaterThanOrEqual(clear)
  if (version === 'full') expect(inner.width).toBeGreaterThanOrEqual(140)
  else expect(inner.width).toBeLessThan(60)
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

test.use({ colorScheme: 'dark' })

test('the sign-in and legal pages show the logo on its tile, a light page does not', async ({ page }) => {
  await page.goto('/login')
  await expectTile(page, 'full')
  await page.setViewportSize({ width: 320, height: 640 })
  await expectTile(page, 'full')
  await expectNoSidewaysScroll(page)

  await page.goto('/legal/terms')
  await expectTile(page, 'symbol')
  await expectNoSidewaysScroll(page)

  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.getByRole('img', { name: 'Calepin Notes' })).toBeVisible()
  await expect(tile(page)).toHaveCount(0)
})

test('the sidebar shows the full logo, or the symbol when narrow, beside the account menu', async ({
  page,
}) => {
  await signIn(page, email, { goto: true })
  const header = page.getByTestId('sidebar-header')
  const menu = page.getByTestId('account-menu')
  const free = async () => {
    const [logo, account] = [await tile(page).boundingBox(), await menu.boundingBox()]
    return logo && account ? account.x - (logo.x + logo.width) : Number.NaN
  }
  await expect(header).toBeVisible()
  await expectTile(page, 'full')
  expect(await free()).toBeGreaterThanOrEqual(0)

  const grip = page.getByRole('separator', { name: /sidebar/i })
  await grip.focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await tile(page).boundingBox())?.width).toBeLessThan(60)
  await expectTile(page, 'symbol')
  expect(await free()).toBeGreaterThanOrEqual(0)

  await page.reload()
  await expectTile(page, 'symbol')
})

test('an optional dark theme shows the logo straight on its own ground', async ({ page }) => {
  // The color theme belongs to the account: this test has its own.
  await signUp(page, 'logo-tile-nord')
  await expectTile(page, 'full')
  await openSettingsTab(page, 'Appearance')
  await page.getByTestId('theme-card-nord').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'nord-dark')
  await page.goto('/')

  await expect(page.getByTestId('sidebar-header').getByRole('img', { name: 'Calepin Notes' })).toBeVisible()
  await expect(tile(page)).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test('the header keeps its height and fits the screen', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await expectTile(page, 'symbol')
    await expectNoSidewaysScroll(page)
    const height = async () => (await page.getByRole('banner').boundingBox())?.height
    const dark = await height()

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(tile(page)).toHaveCount(0)

    expect(await height()).toBe(dark)
  })
})
