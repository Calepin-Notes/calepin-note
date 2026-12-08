import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa'
import { brand, themeColors } from '@calepin/shared/brand'
import { defaultLocale } from '@calepin/shared'

/**
 * Largest file the service worker precaches. The biggest chunks (Mermaid's
 * ELK layout, the notes screen) weigh about 1.5 MB; anything bigger makes
 * the build fail (vite-plugin-pwa throws on Workbox's size warning), so a
 * chunk can never silently drop out of the offline app shell.
 */
export const PRECACHE_MAX_FILE_BYTES = 2 * 1024 * 1024

/**
 * The whole app shell, Shiki grammars, Mermaid and KaTeX included (SPEC §7).
 * Only woff2 fonts: every browser the app supports picks them over the
 * .woff duplicates. Manifest icons and the manifest itself are added by
 * the plugin (`includeManifestIcons`), so PNGs are not globbed twice.
 */
export const PRECACHE_GLOB_PATTERNS = ['**/*.{html,js,css,woff2,svg,ico}']

/**
 * Web app manifest built from shared/src/brand.ts (name, tagline, colors).
 */
export function pwaManifest(): Partial<ManifestOptions> {
  return {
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
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

/**
 * vite-plugin-pwa options: a generated service worker that precaches the
 * app shell and asks before updating (never reloads while the user types).
 * The API is never cached nor answered with the app shell: the data lives
 * in Dexie and goes through the sync engine. Disabled in dev (default).
 */
export function pwaOptions(): Partial<VitePWAOptions> {
  return {
    strategies: 'generateSW',
    registerType: 'prompt',
    injectRegister: false,
    manifest: pwaManifest(),
    includeManifestIcons: true,
    includeAssets: ['apple-touch-icon.png', 'favicon-16.png', 'favicon-32.png', 'favicon-48.png'],
    workbox: {
      globPatterns: PRECACHE_GLOB_PATTERNS,
      maximumFileSizeToCacheInBytes: PRECACHE_MAX_FILE_BYTES,
      navigateFallback: 'index.html',
      navigateFallbackDenylist: [/^\/api\//],
      cleanupOutdatedCaches: true,
    },
  }
}
