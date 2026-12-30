// @vitest-environment node
import { fileURLToPath, URL } from 'node:url'
import { afterEach, expect, test, vi } from 'vitest'
import type { ConfigEnv, UserConfig } from 'vite'
import { contentSecurityPolicy, serializeContentSecurityPolicy } from '@calepin/shared'
import viteConfig, { DESKTOP_DEV_PORT, DESKTOP_MODE } from '../vite.config'

function configFor(mode: string): UserConfig {
  const env: ConfigEnv = { mode, command: 'build' }
  return (viteConfig as (env: ConfigEnv) => UserConfig)(env)
}

const VitePWA = vi.hoisted(() => vi.fn(() => []))
vi.mock('vite-plugin-pwa', () => ({ VitePWA }))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

/** Options the service worker plugin was created with. */
function pwaOptionsUsed(): { disable?: boolean; manifest?: unknown } {
  return (VitePWA.mock.calls[0] as unknown as [{ disable?: boolean; manifest?: unknown }])[0]
}

const pluginNames = (mode: string) =>
  (configFor(mode).plugins ?? []).flat().map((plugin) => (plugin as { name?: string }).name)

const dir = (path: string) => fileURLToPath(new URL(path, import.meta.url))

test('builds the web app into server/public, with the service worker', () => {
  const config = configFor('production')

  expect(config.build?.outDir).toBe(dir('../../server/public'))
  expect(config.server?.port).toBe(5173)
  expect(pwaOptionsUsed().disable).toBe(false)
  expect(pwaOptionsUsed().manifest).toBeDefined()
})

test('builds the desktop app into desktop/dist, without a service worker', () => {
  const config = configFor(DESKTOP_MODE)

  expect(config.build?.outDir).toBe(dir('../../desktop/dist'))
  expect(pwaOptionsUsed().disable).toBe(true)
})

test('gives the desktop shell its own development port', () => {
  expect(configFor(DESKTOP_MODE).server?.port).toBe(DESKTOP_DEV_PORT)
  expect(DESKTOP_DEV_PORT).not.toBe(5173)
})

test('gives the app the version of its release, none otherwise', () => {
  vi.stubEnv('APP_VERSION', '')
  expect(configFor('production').define?.__APP_VERSION__).toBe('""')

  vi.stubEnv('APP_VERSION', '1.2.3')
  expect(configFor('production').define?.__APP_VERSION__).toBe('"1.2.3"')
  expect(configFor(DESKTOP_MODE).define?.__APP_VERSION__).toBe('"1.2.3"')
})

test('refuses to build with something else than a version', () => {
  vi.stubEnv('APP_VERSION', 'v1.2.3')

  expect(() => configFor('production')).toThrow('APP_VERSION must be a version like 1.2.3')
})

test('serves the preview build under the production Content-Security-Policy', () => {
  const headers = configFor('production').preview?.headers as Record<string, string>

  expect(headers['Content-Security-Policy']).toBe(serializeContentSecurityPolicy(contentSecurityPolicy()))
})

test('adds the origins of CSP_CONNECT_EXTRA to the preview policy', () => {
  vi.stubEnv('CSP_CONNECT_EXTRA', 'https://llm.example.test')

  const headers = configFor('production').preview?.headers as Record<string, string>

  expect(headers['Content-Security-Policy']).toBe(
    serializeContentSecurityPolicy(contentSecurityPolicy({ connectExtra: ['https://llm.example.test'] }))
  )
})

test('only the web build has manifests in the other languages', () => {
  expect(pluginNames('production')).toContain('calepin-localized-manifests')
  expect(pluginNames(DESKTOP_MODE)).not.toContain('calepin-localized-manifests')
})

test('only the desktop build moves the side by side breakpoint', () => {
  expect(pluginNames(DESKTOP_MODE)).toContain('calepin-desktop-breakpoint')
  expect(pluginNames('production')).not.toContain('calepin-desktop-breakpoint')
})
