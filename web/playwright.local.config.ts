import base from './playwright.config'

/**
 * Runs the end-to-end suite in a Claude Code cloud session, where the
 * pre-installed Chromium is not the build this Playwright version expects:
 * `pnpm exec playwright test -c playwright.local.config.ts`.
 */
export default {
  ...base,
  use: { ...base.use, launchOptions: { executablePath: '/opt/pw-browsers/chromium' } },
}
