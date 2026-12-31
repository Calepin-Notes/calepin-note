/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import {
  contentSecurityPolicy,
  isAppVersion,
  parseCspOrigins,
  serializeContentSecurityPolicy,
} from '@calepin/shared'
import { brandPlugin } from './build/brand_plugin.ts'
import { desktopBreakpointPlugin } from './build/desktop_breakpoint.ts'
import { localizedManifestsPlugin } from './build/manifest_plugin.ts'
import { pwaOptions } from './build/pwa_config.ts'

/** Vite mode of the desktop (Tauri) build: `vite --mode desktop`. */
export const DESKTOP_MODE = 'desktop'
/** Vite mode of the phone app's (Tauri) build: `vite --mode mobile`. */
export const MOBILE_MODE = 'mobile'
/** `pnpm dev` keeps 5173; the desktop shell has its own dev server. */
export const DESKTOP_DEV_PORT = 5174

const brandCss = fileURLToPath(new URL('./src/styles/brand.generated.css', import.meta.url))

const desktopOutDir = fileURLToPath(new URL('../desktop/dist', import.meta.url))
const webOutDir = fileURLToPath(new URL('../server/public', import.meta.url))

/**
 * Version of the release this build belongs to (`APP_VERSION`: Docker build
 * argument, or environment of the desktop build), empty for any other build.
 */
function releaseVersion(): string {
  const version = process.env.APP_VERSION?.trim() ?? ''
  if (version !== '' && !isAppVersion(version)) {
    throw new Error(`APP_VERSION must be a version like 1.2.3: ${version}`)
  }
  return version
}

export default defineConfig(({ mode }) => {
  const desktop = mode === DESKTOP_MODE
  const native = desktop || mode === MOBILE_MODE
  return {
    plugins: [
      brandPlugin(brandCss),
      vue(),
      ...(desktop ? [desktopBreakpointPlugin()] : []),
      ...(native ? [] : [localizedManifestsPlugin()]),
      tailwindcss(),
      // A native app ships its own files: no service worker, no manifest.
      VitePWA({ ...pwaOptions(), disable: native }),
    ],
    define: { __APP_VERSION__: JSON.stringify(releaseVersion()) },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      host: process.env.VITE_HOST ?? 'localhost',
      port: native ? DESKTOP_DEV_PORT : 5173,
      strictPort: true,
      proxy: {
        '/api': { target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333', changeOrigin: false },
        // Real-time signals (SSE, Transmit).
        '/__transmit': {
          target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333',
          changeOrigin: false,
        },
      },
    },
    /**
     * `vite preview` serves the production build (service worker included)
     * for the offline end-to-end tests; it inherits `server.proxy` for /api.
     * Its document gets the Content-Security-Policy AdonisJS sets in
     * production, so every end-to-end test runs under it.
     */
    preview: {
      port: 4173,
      strictPort: true,
      headers: {
        'Content-Security-Policy': serializeContentSecurityPolicy(
          contentSecurityPolicy({ connectExtra: parseCspOrigins(process.env.CSP_CONNECT_EXTRA) })
        ),
      },
    },
    build: {
      /**
       * Production: AdonisJS serves the SPA from server/public. A native
       * build goes to desktop/dist, which Tauri bundles in the application.
       */
      outDir: native ? desktopOutDir : webOutDir,
      emptyOutDir: true,
    },
    // Modules, like the rest of the app: the export's worker loads fflate on demand.
    worker: { format: 'es' },
    test: {
      environment: 'happy-dom',
      include: ['src/**/*.spec.ts', 'build/**/*.spec.ts'],
    },
  }
})
