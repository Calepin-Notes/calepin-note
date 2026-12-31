import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa'
import { brand, themeColors } from '@calepin/shared/brand'
import { defaultLocale, locales, manifestFileName, type Locale } from '@calepin/shared'

type RuntimeCaching = NonNullable<NonNullable<VitePWAOptions['workbox']>['runtimeCaching']>[number]

/**
 * Largest file the service worker precaches. The biggest ones are Shiki
 * grammars (about 0.8 MB); the notes screen stays below since its
 * editor (CodeMirror) and KaTeX load on demand (`components/lazy.ts`,
 * `markdown/math.ts`, about 0.6 and 0.26 MB). Anything bigger makes
 * the build fail (vite-plugin-pwa throws on Workbox's size warning), so a
 * chunk can never silently drop out of the offline app shell.
 */
export const PRECACHE_MAX_FILE_BYTES = 2 * 1024 * 1024

/**
 * The whole app shell, Shiki grammars, Mermaid and KaTeX included (SPEC §7),
 * but for `PRECACHE_GLOB_IGNORES`.
 * Only woff2 fonts: every browser the app supports picks them over the
 * .woff duplicates. Manifest icons and the manifest itself are added by
 * the plugin (`includeManifestIcons`), so PNGs are not globbed twice; the
 * manifests of the other languages are named here.
 */
export const PRECACHE_GLOB_PATTERNS = [
  '**/*.{html,js,css,woff2,svg,ico}',
  ...locales.filter((locale) => locale !== defaultLocale).map(manifestFileName),
]

/**
 * Mermaid's ELK layout (about 1.5 MB, `import()`ed by Mermaid itself) is left
 * out of the precache: only the diagrams that ask for it (`layout: elk`) load
 * it, the others being drawn with dagre (`mermaidConfig`, issue #50).
 * `ELK_LAYOUT_CACHING` keeps it on the device from its first use on; before
 * that, offline, such a diagram shows its source and a message.
 */
export const PRECACHE_GLOB_IGNORES = ['**/node_modules/**/*', 'assets/elk-*.js']

/**
 * The only file cached when it is used. Its name holds a hash of its
 * content: the cached copy is never stale, and one is enough. The server
 * answers an unknown file with the app shell (server/start/routes/spa.ts):
 * only a script is kept.
 */
export const ELK_LAYOUT_CACHING = {
  urlPattern: /\/assets\/elk-[\w-]+\.js$/,
  handler: 'CacheFirst',
  options: {
    cacheName: 'elk-layout',
    expiration: { maxEntries: 1 },
    plugins: [
      {
        // Copied as text into the worker: nothing from this file is in its reach.
        cacheWillUpdate: async ({ response }: { response: Response }) =>
          response.ok && response.headers.get('content-type')?.includes('javascript') ? response : null,
      },
    ],
  },
} satisfies RuntimeCaching

/**
 * Navigations the service worker never answers with the app shell: the
 * paths server/start/routes/spa.ts keeps out of the SPA fallback (the JSON
 * API and the MCP endpoint).
 */
export const NAVIGATE_FALLBACK_DENYLIST = [/^\/api\//, /^\/mcp$/]

/**
 * Web app manifest built from shared/src/brand.ts (name, tagline, colors).
 * The manifest has no standard field for a dark color scheme: its colors
 * (install splash screen, title bar) are the light pair. The dark pair is
 * applied by the `<meta name="theme-color" media="(prefers-color-scheme:
 * dark)">` of index.html, which browsers prefer over the manifest once the
 * page is loaded. The experimental `user_preferences` member is not used.
 *
 * One manifest per language, linked by the app (`helpers/manifest_link.ts`):
 * the `*_localized` members follow the browser's language, not the one chosen
 * in the app. They differ by their texts only: `id` names the installed app
 * whatever the manifest's address, so it must stay the same in all of them.
 */
export function pwaManifest(locale: Locale = defaultLocale): Partial<ManifestOptions> {
  return {
    name: brand.name,
    short_name: brand.shortName,
    description: brand.tagline[locale],
    lang: locale,
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // The manifest has no standard dark field: it keeps the light identity,
    // and the app's theme-color metas tint the chrome in dark mode.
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
      globIgnores: PRECACHE_GLOB_IGNORES,
      runtimeCaching: [ELK_LAYOUT_CACHING],
      maximumFileSizeToCacheInBytes: PRECACHE_MAX_FILE_BYTES,
      navigateFallback: 'index.html',
      navigateFallbackDenylist: NAVIGATE_FALLBACK_DENYLIST,
      cleanupOutdatedCaches: true,
    },
  }
}
