import { defineConfig, devices } from '@playwright/test'

/** Offline specs need the service worker, which only the production build has. */
const pwaSpecs = /(?:offline|attachments_offline)\.spec\.ts$/

/** The marketing site (site/), a static build of its own. */
const siteSpecs = /\/site\.spec\.ts$/

/** The desktop app's own build, in a browser whose native side is played by e2e/desktop_app.ts. */
const desktopSpecs = /\/desktop_[a-z_]+\.spec\.ts$/

/** The phone app's own build, its native side played the same way. */
const phoneAppSpecs = /\/phone_app[a-z_]*\.spec\.ts$/

/** Files of the desktop build, kept away from desktop/dist (the installers' build). */
const desktopOutDir = 'node_modules/.cache/desktop-e2e'
const phoneAppOutDir = 'node_modules/.cache/phone-app-e2e'

/**
 * The device preset claims to be Windows. Keep the real user agent instead: the
 * app picks Ctrl or Cmd from it, and `ControlOrMeta` follows the host.
 */
const desktopChrome = Object.fromEntries(
  Object.entries(devices['Desktop Chrome']).filter(([option]) => option !== 'userAgent')
)

/**
 * The address of the `custom` AI provider of assistant.spec.ts, allowed the
 * way an operator allows theirs (issue #133).
 */
const cspConnectExtra = 'https://llm.example.test'

/**
 * End-to-end tests against the real stack: Postgres + Mailpit from
 * docker/docker-compose.yml, and AdonisJS. Both projects
 * load the production build served by `vite preview` (port 4173, /api
 * proxied to AdonisJS like the dev server): bundled pages load much faster
 * than the dev server's on-demand modules, on CI's two cores above all.
 * Project "chromium" blocks the service worker, so each test reaches the
 * network; project "pwa" keeps it for the offline specs.
 * Project "site" runs on the built marketing site (port 4321).
 * Project "desktop" runs on the desktop build of the SPA (port 4174),
 * project "phone-app" on the phone one (port 4175).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  /**
   * CI would default to `dot`, which hides durations: `list` prints each test
   * with its time, `github` annotates failures in the PR. Locally `list` stays.
   */
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  /** Ends each run (or shard) with the slowest spec files, to know what to speed up. */
  reportSlowTests: { max: 10, threshold: 15_000 },
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: [pwaSpecs, siteSpecs, desktopSpecs, phoneAppSpecs],
      use: { ...desktopChrome, baseURL: 'http://localhost:4173', serviceWorkers: 'block' },
    },
    {
      name: 'pwa',
      testMatch: pwaSpecs,
      use: { ...desktopChrome, baseURL: 'http://localhost:4173' },
    },
    {
      name: 'desktop',
      testMatch: desktopSpecs,
      use: { ...desktopChrome, baseURL: 'http://localhost:4174' },
    },
    {
      name: 'phone-app',
      testMatch: phoneAppSpecs,
      use: {
        ...desktopChrome,
        viewport: devices['iPhone 15'].viewport,
        hasTouch: true,
        isMobile: true,
        baseURL: 'http://localhost:4175',
      },
    },
    {
      name: 'site',
      testMatch: siteSpecs,
      use: { ...desktopChrome, baseURL: 'http://localhost:4321' },
    },
  ],
  // Started in order: @calepin/shared is built before the web build needs it.
  webServer: [
    {
      // AdonisJS only: no test loads the Vite dev server. A running `pnpm dev` is reused.
      command: 'pnpm --dir .. --filter @calepin/shared build && pnpm --dir .. --filter server dev',
      // The suite signs up, signs in and asks for mails far more often than the default limits
      // allow: its parallel workers share one IP address.
      env: {
        REGISTRATION_LIMIT_PER_HOUR: '1000',
        AUTH_LIMIT_PER_MINUTE: '1000',
        EMAILS_LIMIT_PER_15_MINUTES: '1000',
        TWO_FACTOR_LIMIT_PER_MINUTE: '1000',
        // Counters in memory, gone with the server: the database store keeps them across
        // runs, and an earlier run (or a `pnpm dev` with the default limits) would make
        // sign-ups of the next one fail with 429.
        LIMITER_STORE: 'memory',
        CSP_CONNECT_EXTRA: cspConnectExtra,
      },
      // Any answer means the API is up (401 without a session).
      url: 'http://localhost:3333/api/auth/me',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Always a fresh build: a stale one would test old code.
      command: 'pnpm exec vite build && pnpm exec vite preview',
      // The preview document gets the production Content-Security-Policy.
      // Built like a release, later than every entry of "What's new" (whats_new.spec.ts).
      env: { CSP_CONNECT_EXTRA: cspConnectExtra, APP_VERSION: '99.0.0' },
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      command: `pnpm exec vite build --mode desktop --outDir ${desktopOutDir} && pnpm exec vite preview --mode desktop --port 4174 --outDir ${desktopOutDir}`,
      url: 'http://localhost:4174',
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      command: `pnpm exec vite build --mode mobile --outDir ${phoneAppOutDir} && pnpm exec vite preview --mode mobile --port 4175 --outDir ${phoneAppOutDir}`,
      url: 'http://localhost:4175',
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      // `--ignore-lock` also keeps the preview in the foreground (Astro detaches it under an AI agent).
      command:
        'pnpm --dir .. --filter site build && pnpm --dir .. --filter site preview --port 4321 --ignore-lock',
      url: 'http://localhost:4321',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
