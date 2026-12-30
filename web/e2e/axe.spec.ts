import { expect, test, type Page } from '@playwright/test'
import { violations } from './axe'

/** The automated check itself: it reads the colors a page rests on, not those of a fade (issue #432). */
async function show(page: Page, colors: { from: string; to: string }): Promise<void> {
  await page.goto('about:blank')
  await page.setContent(`<!doctype html><html lang="en"><title>Fade</title>
    <style>
      button { font-size: 16px; background: #ffffff; color: ${colors.from}; transition: color 1s linear }
      button.shown { color: ${colors.to} }
    </style>
    <main><h1>Fade</h1><button type="button">Verify</button></main>`)
  // The first colors are drawn before they change: the fade really starts.
  await page.evaluate(async () => {
    const button = document.querySelector('button')
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    button?.classList.add('shown')
    if (document.getAnimations().length !== 1) throw new Error('No fade is running')
  })
}

test('waits for the end of a fade before it judges the contrast', async ({ page }) => {
  await show(page, { from: 'transparent', to: '#000000' })

  expect(await violations(page)).toEqual([])
})

test('still reports a contrast too low once the fade is over', async ({ page }) => {
  await show(page, { from: '#000000', to: '#cccccc' })

  expect(await violations(page)).toEqual([expect.stringContaining('color-contrast: button')])
})
