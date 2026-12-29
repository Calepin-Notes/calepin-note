import { expect, test } from '@playwright/test'
import { violations } from './axe'
import { waitForMailHtml } from './mailpit'
import { signUp } from './session'

/**
 * The HTML of a transactional e-mail as the reader sees it (issue #334), in
 * the browser: real mail clients are checked by hand (#381).
 */
for (const width of [600, 360]) {
  test(`the confirmation e-mail shows its address and its logo at ${width} px`, async ({ page, baseURL }) => {
    const email = await signUp(page, `mail-${width}`)
    const html = await waitForMailHtml(email)
    await page.setViewportSize({ width, height: 800 })
    // The logo is asked at APP_URL; here the app under test serves it.
    await page.route('**/email-logo.png', async (route) =>
      route.fulfill({ response: await page.request.get(`${baseURL}/email-logo.png`) })
    )
    await page.goto('about:blank')
    await page.setContent(html)

    await expect(page).toHaveTitle(/^Confirm your email address for /)
    const button = page.getByRole('link', { name: 'Confirm my email' })
    const href = (await button.getAttribute('href')) ?? ''
    expect(href).toContain('/verify-email?token=')
    await expect(page.getByRole('link', { name: href, exact: true })).toBeVisible()
    const logo = page.getByRole('img')
    await expect(logo).toBeVisible()
    await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(948)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    expect(await violations(page)).toEqual([])
  })
}
