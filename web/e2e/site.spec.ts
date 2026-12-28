import { expect, test, type Page } from '@playwright/test'
import {
  brand,
  themeAppearances,
  themeFamilies,
  themeOf,
  themePalettes,
  type ThemeFamily,
  type ThemeName,
} from '@calepin/shared/brand'
import { violations } from './axe'

/**
 * Theme picker of the marketing site (site/): the whole page takes the colors
 * of the app's themes, without a script. Reduced motion shows every scene in
 * its final state, so that axe reads settled colors.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } })

function rgb(hex: string): string {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${channels.join(', ')})`
}

const card = (page: Page, family: ThemeFamily) =>
  page.getByTestId('theme-picker').locator('label', {
    has: page.getByRole('radio', { name: family === 'calepin' ? brand.shortName : family }),
  })

const expectPageIn = async (page: Page, theme: ThemeName) => {
  await expect(page.locator('html')).toHaveCSS('background-color', rgb(themePalettes[theme].cream))
  await expect(page.locator('html')).toHaveCSS('color', rgb(themePalettes[theme].cocoa))
}

test('a visitor recolors the whole page with a theme, then turns it dark', async ({ page }) => {
  await page.goto('/')
  await expectPageIn(page, 'light')

  await card(page, 'nord').click()

  await expect(page.getByRole('radio', { name: 'Nord' })).toBeChecked()
  await expectPageIn(page, 'nord-light')

  await page.getByTestId('theme-picker').getByText('Dark', { exact: true }).click()

  await expectPageIn(page, 'nord-dark')
  await expect(page.getByRole('banner').getByRole('img', { name: brand.name })).toHaveAttribute(
    'src',
    /inverse/
  )
  // The miniatures follow the mode, each in its own theme.
  await expect(page.locator("[data-theme-preview='gruvbox']")).toHaveCSS(
    'background-color',
    rgb(themePalettes['gruvbox-dark'].white)
  )
})

test('the arrow keys move the choice from one theme to the next', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: brand.shortName }).focus()

  await page.keyboard.press('ArrowRight')

  await expectPageIn(page, 'graphite-light')
})

test('the page opens on the reference theme, light, even on a dark system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })

  await page.goto('/')

  await expectPageIn(page, 'light')
})

test('a reload brings the reference theme back', async ({ page }) => {
  await page.goto('/')
  await card(page, 'nord').click()
  await expectPageIn(page, 'nord-light')

  await page.reload()

  await expectPageIn(page, 'light')
  // Firefox keeps the state of form fields across a reload unless told not to.
  for (const radio of await page.getByRole('radio').all()) {
    await expect(radio).toHaveAttribute('autocomplete', 'off')
  }
})

test('the page is accessible in every theme', async ({ page }) => {
  test.slow()
  await page.goto('/')
  const found: string[] = []
  for (const appearance of themeAppearances) {
    await page.locator(`label:has(#appearance-${appearance})`).click()
    for (const family of themeFamilies) {
      const theme = themeOf(family, appearance)
      await card(page, family).click()
      await expectPageIn(page, theme)
      // Links and buttons fade from one color to the next: wait for the last one.
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)))
      found.push(...(await violations(page)).map((violation) => `${theme}: ${violation}`))
    }
  }
  expect(found).toEqual([])
})

test('a visitor goes from the home page to the page about AI agents, and to its translation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')

  await page.getByRole('banner').getByRole('link', { name: 'AI agents' }).click()

  await expect(page).toHaveURL('/agents/')
  await expect(page.locator('#connect')).toContainText('claude mcp add --transport http')

  await page.getByRole('link', { name: 'Lire cette page en français' }).click()

  await expect(page).toHaveURL('/fr/agents/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
})

test('no page scrolls sideways, from phones to laptops', async ({ page }) => {
  for (const path of ['/', '/fr/', '/agents/', '/fr/agents/']) {
    await page.goto(path)
    for (const width of [375, 768, 820, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(overflow, `${path} at ${width}px`).toBe(0)
    }
  }
})

test('every feature and every agent template is illustrated by its own icon', async ({ page }) => {
  for (const [path, title, count] of [
    ['/', 'And everything else, already there', 8],
    ['/fr/', 'Et tout le reste, déjà là', 8],
    ['/agents/', 'Templates written for agents', 5],
    ['/fr/agents/', 'Des modèles écrits pour les agents', 5],
  ] as const) {
    await page.goto(path)
    const cards = page.getByRole('region', { name: title }).getByRole('listitem')
    await expect(cards).toHaveCount(count)

    const drawings = new Set<string>()
    for (const item of await cards.all()) {
      const icon = item.getByTestId('feature-icon').locator('svg')
      await expect(icon).toBeVisible()
      drawings.add(await icon.innerHTML())
    }
    expect(drawings.size).toBe(count)
  }
})

test('the page about AI agents is accessible', async ({ page }) => {
  await page.goto('/agents/')
  expect(await violations(page)).toEqual([])
})

test('the home page leads a newcomer to the sign-up, in the language of the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/fr/')

  await expect(page.getByTestId('sign-up')).toHaveAttribute('href', `https://${brand.appDomain}/register?lang=fr`)
  await expect(page.getByTestId('download')).toBeVisible()

  await page.goto('/')

  await expect(page.getByTestId('sign-up')).toHaveAttribute('href', `https://${brand.appDomain}/register`)
})

test('the download section offers the installers of every system', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.getByTestId('download').click()
  await expect(page.getByTestId('download-macos')).toBeInViewport()

  const latest = `https://github.com/${brand.repository}/releases/latest/download`
  await expect(page.getByTestId('download-macos')).toHaveAttribute('href', `${latest}/${brand.desktopDownloads.macos}`)
  await expect(page.getByTestId('download-macos-intel')).toHaveAttribute('href', `${latest}/${brand.desktopDownloads.macosIntel}`)
  await expect(page.getByTestId('download-windows')).toHaveAttribute('href', `${latest}/${brand.desktopDownloads.windows}`)
  await expect(page.getByTestId('download-appimage')).toHaveAttribute('href', `${latest}/${brand.desktopDownloads.appImage}`)
  await expect(page.getByTestId('download-deb')).toHaveAttribute('href', `${latest}/${brand.desktopDownloads.deb}`)
})

test('a phone is offered the sign-up, not the desktop app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  await expect(page.getByTestId('sign-up')).toBeVisible()
  await expect(page.getByTestId('download')).toBeHidden()
})
