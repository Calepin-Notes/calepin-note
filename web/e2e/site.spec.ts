import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import {
  brand,
  logoTileColor,
  themeAppearances,
  themeFamilies,
  themeOf,
  themePalettes,
  type ThemeFamily,
  type ThemeName,
} from '@calepin/shared/brand'
import { mcpConnectSnippets } from '@calepin/shared'
import { violations } from './axe'
import { drawnContrast, settledColors } from './contrast'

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
  await expect(page.locator('html')).toHaveCSS('background-color', rgb(themePalettes[theme].page))
  await expect(page.locator('html')).toHaveCSS('color', rgb(themePalettes[theme].ink))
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
    rgb(themePalettes['gruvbox-dark'].surface)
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

test('the focus ring stands out on the page and on the closing band, in every theme', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  const onPage = page.getByTestId('sign-up')
  const onBand = page.locator('.bg-accent-strong').getByRole('link').first()
  const failing: string[] = []
  for (const appearance of themeAppearances) {
    await page.locator(`label:has(#appearance-${appearance})`).click()
    for (const family of themeFamilies) {
      await card(page, family).click()
      await expectPageIn(page, themeOf(family, appearance))
      for (const link of [onPage, onBand]) {
        await page.keyboard.press('Tab')
        await link.focus()
        await expect(link).toHaveCSS('outline-style', 'solid')
        await settledColors(page)
        const ratio = await drawnContrast(link, { property: 'outline-color', from: 'parent' })
        if (ratio < 3) failing.push(`${themeOf(family, appearance)}: ${ratio.toFixed(2)}`)
      }
    }
  }
  expect(failing).toEqual([])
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

for (const width of [390, 768]) {
  test(`at ${width} px, the menu leads to every section and to the page about AI agents`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    const banner = page.getByRole('banner')
    const menu = banner.getByTestId('site-menu')
    await expect(banner.getByRole('link', { name: 'Download' })).toBeHidden()

    // Opened from the keyboard.
    await menu.locator('summary').focus()
    await page.keyboard.press('Enter')
    for (const name of ['Features', 'AI agents', 'Themes', 'Download', 'Questions']) {
      await expect(menu.getByRole('link', { name })).toBeInViewport()
    }
    expect(await violations(page)).toEqual([])

    // The menu stays open (no script closes it): the section lands below it.
    await menu.getByRole('link', { name: 'Download' }).click()
    await expect(page).toHaveURL('/#download')
    const title = page.locator('#download h2').first()
    await expect(title).toBeInViewport()
    const panel = await menu.getByTestId('site-menu-panel').boundingBox()
    const section = await title.boundingBox()
    expect(section?.y).toBeGreaterThanOrEqual((panel?.y ?? 0) + (panel?.height ?? 0))

    await menu.getByRole('link', { name: 'AI agents' }).click()
    await expect(page).toHaveURL('/agents/')
  })
}

test('on a phone, the page about AI agents has the same menu, in its language', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/fr/agents/')
  const menu = page.getByRole('banner').getByTestId('site-menu')
  await menu.locator('summary').click()

  await expect(menu.getByRole('link', { name: 'Agents IA' })).toHaveAttribute('aria-current', 'page')
  await menu.getByRole('link', { name: 'Télécharger' }).click()

  await expect(page).toHaveURL('/fr/#download')
  await expect(page.locator('#download h2').first()).toBeInViewport()
})

test('a wide screen shows the sections in the header, without a menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')

  await expect(page.getByRole('banner').getByRole('link', { name: 'Download' })).toBeVisible()
  await expect(page.getByTestId('site-menu')).toBeHidden()
})

test('no page scrolls sideways, from phones to laptops', async ({ page }) => {
  for (const path of ['/', '/fr/', '/agents/', '/fr/agents/']) {
    await page.goto(path)
    for (const width of [320, 375, 768, 820, 1024, 1280]) {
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

  const latest = `https://github.com/${brand.downloadsRepository}/releases/latest/download`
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

/** The Content-Security-Policy Caddy gives the site: the preview server sends none. */
const sitePolicy = /default-src 'none'; script-src[^"]+/.exec(
  readFileSync(new URL('../../docker/Caddyfile', import.meta.url), 'utf8')
)?.[0]

const servedAsInProduction = (page: Page) =>
  page.route('**/agents/', async (route) => {
    const response = await route.fetch()
    if (!sitePolicy) throw new Error('no policy with a script-src in the Caddyfile')
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': sitePolicy },
    })
  })

test('a visitor picks their agent and copies the exact text to paste', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await servedAsInProduction(page)
  const snippets = mcpConnectSnippets({ origin: `https://${brand.appDomain}`, secret: 'cpn_…' })
  await page.goto('/agents/')
  const tabs = page.getByTestId('connect-tabs')

  for (const [name, target] of [
    ['Claude Code', 'claude_code'],
    ['Codex', 'codex'],
    ['Other MCP clients', 'json'],
  ] as const) {
    await tabs.locator('label', { hasText: name }).click()
    await expect(tabs.getByRole('radio', { name })).toBeChecked()
    await expect(tabs.locator('pre:visible')).toHaveCount(1)

    const panel = page.getByTestId(`connect-panel-${target}`)
    await panel.getByRole('button', { name: 'Copy' }).click()

    await expect(panel.getByRole('button', { name: 'Copied' })).toBeVisible()
    await expect(panel.getByRole('status')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(snippets[target])
    expect(await violations(page)).toEqual([])
  }
})

test('selecting a command by hand copies the same text as the button', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const snippets = mcpConnectSnippets({ origin: `https://${brand.appDomain}`, secret: 'cpn_…' })
  await page.goto('/agents/')
  const tabs = page.getByTestId('connect-tabs')

  for (const [name, target] of [
    ['Claude Code', 'claude_code'],
    ['Codex', 'codex'],
    ['Other MCP clients', 'json'],
  ] as const) {
    await tabs.locator('label', { hasText: name }).click()
    await page
      .getByTestId(`connect-panel-${target}`)
      .locator('code')
      .evaluate((code) => window.getSelection()?.selectAllChildren(code))
    await page.keyboard.press('ControlOrMeta+C')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.trimEnd()).toBe(snippets[target])
  }
})

test('a refused clipboard leaves the command selected', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  })
  await page.goto('/fr/agents/')
  const panel = page.getByTestId('connect-panel-claude_code')

  await panel.getByRole('button', { name: 'Copier' }).click()

  await expect(panel.getByRole('status')).toHaveText('Sélectionné, à copier au clavier')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('claude mcp add')
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the tabs still work, and no dead copy button shows', async ({ page }) => {
    await page.goto('/agents/')
    const tabs = page.getByTestId('connect-tabs')

    await tabs.locator('label', { hasText: 'Codex' }).click()

    await expect(page.getByTestId('connect-panel-codex')).toBeVisible()
    await expect(page.getByTestId('connect-panel-claude_code')).toBeHidden()
    await expect(page.locator('[data-copy]:visible')).toHaveCount(0)
  })
})

/** Animations that never end and are running now. */
const endlessAnimations = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          ({ effect, playState }) => playState === 'running' && effect?.getTiming().iterations === Infinity
        ).length
  )

test.describe('with animations', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  for (const [path, name] of [
    ['/', 'Pause the animations'],
    ['/fr/', 'Mettre les animations en pause'],
    ['/agents/', 'Pause the animations'],
    ['/fr/agents/', 'Mettre les animations en pause'],
  ] as const) {
    test(`${path} stops its endless animations from the keyboard, and starts them again`, async ({
      page,
    }) => {
      await page.goto(path)
      const pause = page.getByRole('checkbox', { name })
      await expect(page.getByTestId('motion-toggle')).toBeInViewport()
      expect(await endlessAnimations(page)).toBeGreaterThan(0)

      await pause.focus()
      await page.keyboard.press('Space')

      await expect(pause).toBeChecked()
      expect(await endlessAnimations(page)).toBe(0)

      await page.keyboard.press('Space')

      await expect(pause).not.toBeChecked()
      expect(await endlessAnimations(page)).toBeGreaterThan(0)
    })
  }

  test('the pause control follows the animated scenes, shows them finished, and leaves with them', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const control = page.getByTestId('motion-toggle')

    await page.locator('#scenes section').nth(2).scrollIntoViewIfNeeded()
    await expect(control).toBeInViewport()
    await control.click()

    await expect(page.getByRole('checkbox', { name: 'Pause the animations' })).toBeChecked()
    // Every line of a scene is there: the clock rests past the end of its cycle.
    for (const line of await page.locator('.appear').all()) await expect(line).toHaveCSS('opacity', '1')

    await page.locator('#faq').scrollIntoViewIfNeeded()
    await expect(control).not.toBeInViewport()
  })
})

test('a visitor who asked for reduced motion gets no animation, and no control for them', async ({
  page,
}) => {
  for (const path of ['/', '/agents/']) {
    await page.goto(path)
    expect(await endlessAnimations(page)).toBe(0)
    await expect(page.getByTestId('motion-toggle')).toBeHidden()
  }
})

for (const [path, locale] of [
  ['/', 'en'],
  ['/fr/', 'fr'],
  ['/agents/', 'en'],
  ['/fr/agents/', 'fr'],
] as const) {
  test(`${path} gives shared links a preview image in its language`, async ({ page, request }) => {
    await page.goto(path)
    const meta = (property: string) => page.locator(`meta[property="${property}"]`)

    // The servers that draw previews need the whole address.
    await expect(meta('og:image')).toHaveAttribute(
      'content',
      `https://${brand.domain}/social/${locale}.png`
    )
    await expect(meta('og:image:alt')).toHaveAttribute('content', new RegExp(brand.tagline[locale]))
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      'content',
      'summary_large_image'
    )
    const image = await request.get(`/social/${locale}.png`)
    expect(image.ok()).toBe(true)
    expect(image.headers()['content-type']).toBe('image/png')
  })

  test(`${path} hides the small texts of its mockups from screen readers, next to a text that is read`, async ({
    page,
  }) => {
    await page.goto(path)

    const tooSmall = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      while (walker.nextNode()) {
        const parent = walker.currentNode.parentElement
        const text = walker.currentNode.textContent?.trim()
        if (!parent || !text || parent.closest('script, [aria-hidden="true"]')) continue
        if (Number.parseFloat(getComputedStyle(parent).fontSize) < 12) found.push(text)
      }
      return found
    })

    expect(tooSmall).toEqual([])
    // Every hidden mockup has its section's title and text beside it.
    for (const mockup of await page.locator('section > [aria-hidden="true"]').all()) {
      const section = mockup.locator('xpath=..')
      await expect(section.getByRole('heading').first()).toBeVisible()
      await expect(section.getByRole('paragraph').first()).toBeVisible()
    }
  })

  test(`${path} has footer links at least 24px high`, async ({ page }) => {
    await page.goto(path)
    const links = page.getByRole('contentinfo').getByRole('link')

    await expect(links).not.toHaveCount(0)
    for (const link of await links.all()) {
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(24)
    }
  })
}

for (const [path, width] of [
  ['/', 320],
  ['/fr/', 320],
  ['/fr/', 390],
  ['/fr/', 640],
  ['/fr/', 768],
  ['/fr/', 1024],
] as const) {
  test(`dark Calepin puts the logo on its butter tile, inside the header of ${path} at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(path)
    const tile = page.getByTestId('logo-tile')
    await expect(tile).toBeHidden()

    // By their ids: the labels are in the language of the page.
    await page.locator('label[for="appearance-dark"], label:has(#appearance-dark)').click()

    await expect(tile).toBeVisible()
    await expect(tile).toHaveCSS('background-color', rgb(logoTileColor))
    const logo = page.getByRole('banner').getByRole('img', { name: brand.name })
    await expect(logo).toHaveCount(1)
    await expect(logo).not.toHaveAttribute('src', /inverse/)
    const drawn = (await logo.boundingBox())?.width ?? 0
    // The full logo is never under 140 px: a phone shows the symbol alone.
    if (width < 640) expect(drawn).toBeLessThan(40)
    else expect(drawn).toBeGreaterThanOrEqual(140)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)

    await page.locator('label:has(#theme-nord)').click()
    await expect(tile).toBeHidden()
  })
}

for (const path of ['/', '/fr/', '/fr/agents/']) {
  test(`the full logo is never under 140 px in the header of ${path}: a small phone has the symbol`, async ({
    page,
  }) => {
    const header = page.getByRole('banner')
    const logo = header.getByRole('img', { name: brand.name })
    await page.goto(path)
    // The page about agents has no theme picker: light only.
    for (const dark of path === '/fr/agents/' ? [false] : [false, true]) {
      if (dark) {
        // An optional theme: dark Calepin has its own tile, tested above.
        await page.locator('label:has(#theme-nord)').click()
        await page.locator('label:has(#appearance-dark)').click()
      }
      for (const width of [320, 359, 360, 390, 639, 640]) {
        await page.setViewportSize({ width, height: 800 })
        await expect(logo).toHaveCount(1)
        const box = await logo.boundingBox()
        const nav = await header.getByRole('navigation').boundingBox()
        if (!box || !nav) throw new Error('The header is not on screen')
        if (width < 360) expect(box.width, `${width} px`).toBeLessThan(60)
        else expect(box.width, `${width} px`).toBeGreaterThanOrEqual(140)
        expect(nav.x, `${width} px`).toBeGreaterThanOrEqual(box.x + box.width)
        // The same room on both sides: nothing goes past the padding of the header.
        expect(nav.x + nav.width, `${width} px`).toBeLessThanOrEqual(width - box.x + 0.5)
      }
    }
  })
}
