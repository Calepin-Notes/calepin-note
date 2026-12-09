import { expect, test } from '@playwright/test'

test('the browser reports the host platform, so shortcuts use the right modifier', async ({ page }) => {
  await page.goto('/login')

  const userAgent = await page.evaluate(() => navigator.userAgent)

  expect(userAgent.includes('Macintosh')).toBe(process.platform === 'darwin')
  expect(userAgent.includes('Windows')).toBe(process.platform === 'win32')
})
