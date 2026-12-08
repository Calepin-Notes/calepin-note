import { defineConfig, devices } from '@playwright/test'

/** Offline specs need the service worker, which only the production build has. */
const pwaSpecs = /offline\.spec\.ts$/

/**
 * End-to-end tests against the real stack: Postgres + Mailpit from
 * docker/docker-compose.yml, AdonisJS and Vite started by `pnpm dev`.
 * Project "chromium" runs against the Vite dev server (no service worker);
 * project "pwa" against the production build served by `vite preview`
 * (port 4173, /api proxied to AdonisJS like the dev server).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: pwaSpecs,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5173' },
    },
    {
      name: 'pwa',
      testMatch: pwaSpecs,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' },
    },
  ],
  // Started in order: `pnpm dev` builds @calepin/shared before the web build needs it.
  webServer: [
    {
      command: 'pnpm --dir .. dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Always a fresh build: a stale one would test old code.
      command: 'pnpm exec vite build && pnpm exec vite preview',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
})
