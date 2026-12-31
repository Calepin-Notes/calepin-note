// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { expect, test } from 'vitest'
import { brand, themeColors } from '@calepin/shared/brand'
import { defaultLocale } from '@calepin/shared'
import {
  ELK_LAYOUT_CACHING,
  PRECACHE_GLOB_PATTERNS,
  PRECACHE_MAX_FILE_BYTES,
  pwaManifest,
  pwaOptions,
} from './pwa_config'

const publicDir = fileURLToPath(new URL('../public/', import.meta.url))

/** Whether the service worker keeps the answer of an address when it is used. */
const cachedOnUse = (path: string) =>
  (pwaOptions().workbox?.runtimeCaching ?? []).some(
    ({ urlPattern }) => !(urlPattern instanceof RegExp) || urlPattern.test(`https://app.example.test${path}`)
  )

test('builds the manifest from the brand file', () => {
  const manifest = pwaManifest()

  expect(manifest).toMatchObject({
    name: brand.name,
    short_name: brand.shortName,
    description: brand.tagline[defaultLocale],
    lang: defaultLocale,
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: themeColors.light.theme,
    background_color: themeColors.light.background,
  })
})

test('the French manifest differs by its texts only: the installed app stays the same', () => {
  const french = pwaManifest('fr')

  expect(french).toEqual({ ...pwaManifest(), lang: 'fr', description: brand.tagline.fr })
})

test('declares the 192, 512 and maskable icons of the logo kit, which exist in public/', () => {
  const icons = pwaManifest().icons ?? []

  expect(icons.map((icon) => [icon.sizes, icon.purpose])).toEqual([
    ['192x192', 'any'],
    ['512x512', 'any'],
    ['512x512', 'maskable'],
  ])
  expect(icons.every((icon) => existsSync(`${publicDir}${icon.src.slice(1)}`))).toBe(true)
})

test('precaches html, scripts, styles, woff2 fonts and icons, but not the woff duplicates', () => {
  const [pattern] = PRECACHE_GLOB_PATTERNS

  expect(PRECACHE_GLOB_PATTERNS.slice(1)).toEqual(['manifest.fr.webmanifest'])
  expect(pattern).toMatch(/\{(?:\w+,)*html(?:,\w+)*\}/)
  expect(['js', 'css', 'woff2', 'svg', 'ico'].every((ext) => pattern?.includes(ext))).toBe(true)
  expect(pattern).not.toMatch(/[{,]woff[,}]/)
})

test('keeps the precache size limit above the largest chunk and fails the build beyond it', () => {
  const options = pwaOptions()

  expect(options.workbox?.maximumFileSizeToCacheInBytes).toBe(PRECACHE_MAX_FILE_BYTES)
  expect(PRECACHE_MAX_FILE_BYTES).toBeGreaterThanOrEqual(1024 * 1024)
  // true would only warn: an oversized chunk would silently be left out offline.
  expect(options.showMaximumFileSizeToCacheInBytesWarning).toBeUndefined()
})

test('falls back to the app shell for navigations, never for the API, and never caches the API', () => {
  const { workbox } = pwaOptions()
  const denylist = workbox?.navigateFallbackDenylist ?? []

  expect(workbox?.navigateFallback).toBe('index.html')
  expect(denylist.some((rule) => rule.test('/api/auth/me'))).toBe(true)
  expect(denylist.some((rule) => rule.test('/mcp'))).toBe(true)
  expect(denylist.some((rule) => rule.test('/settings'))).toBe(false)
  expect(denylist.some((rule) => rule.test('/mcp-notes'))).toBe(false)
  expect(cachedOnUse('/api/sync/pull')).toBe(false)
})

test("leaves Mermaid's ELK layout out of the precache and keeps it once used", () => {
  const { workbox } = pwaOptions()

  expect(workbox?.globIgnores).toContain('assets/elk-*.js')
  expect(cachedOnUse('/assets/elk-O5DQBFGD-alo6p1ny.js')).toBe(true)
  expect(ELK_LAYOUT_CACHING.handler).toBe('CacheFirst')
  // Everything else is precached or never cached.
  expect(cachedOnUse('/assets/mermaid.core-CiXz0N-_.js')).toBe(false)
  expect(cachedOnUse('/')).toBe(false)
})

test('keeps the ELK layout only when the server sent a script', async () => {
  const [plugin] = ELK_LAYOUT_CACHING.options.plugins
  const kept = (body: string, status: number, type: string) => {
    const response = new Response(body, { status, headers: { 'content-type': type } })
    return plugin?.cacheWillUpdate({ response })
  }

  expect(await kept('export {}', 200, 'text/javascript; charset=utf-8')).toBeInstanceOf(Response)
  expect(await kept('<!doctype html>', 200, 'text/html; charset=utf-8')).toBeNull()
  expect(await kept('', 503, 'text/javascript')).toBeNull()
})

test('serves the public page of a shared note from the app shell and never answers its API', () => {
  const { workbox } = pwaOptions()
  const denylist = workbox?.navigateFallbackDenylist ?? []
  const slug = 'AAAAAAAAAAAAAAAAAAAAAA'

  expect(denylist.some((rule) => rule.test(`/s/${slug}`))).toBe(false)
  expect(denylist.some((rule) => rule.test(`/api/shared/${slug}`))).toBe(true)
  expect(denylist.some((rule) => rule.test(`/api/shared/${slug}/attachments/a`))).toBe(true)
  // Never cached: a revoked link is never answered from the device.
  expect(cachedOnUse(`/api/shared/${slug}`)).toBe(false)
  expect(cachedOnUse(`/api/shared/${slug}/attachments/a`)).toBe(false)
})

test('asks before updating and registers the worker from the app', () => {
  const options = pwaOptions()

  expect(options.registerType).toBe('prompt')
  expect(options.injectRegister).toBe(false)
  expect(options.devOptions?.enabled).toBeUndefined()
})

test('references every precached public asset that exists', () => {
  const assets = pwaOptions().includeAssets as string[]

  expect(assets.every((asset) => existsSync(`${publicDir}${asset}`))).toBe(true)
  expect(readFileSync(`${publicDir}apple-touch-icon.png`).length).toBeGreaterThan(0)
})
