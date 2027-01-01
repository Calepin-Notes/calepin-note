import { brand } from '@calepin/shared/brand'

/** Vite mode of the desktop (Tauri) build, see vite.config.ts. */
export const DESKTOP_MODE = 'desktop'

/** Vite mode of the phone app's (Tauri) build, see vite.config.ts. */
export const MOBILE_MODE = 'mobile'

/** Server the desktop app talks to during development (`pnpm dev`). */
export const DESKTOP_DEV_SERVER = 'http://localhost:3333'

/** True in the desktop app, for what a computer has: windows, tray, local server, plugins. */
export function isDesktop(): boolean {
  return import.meta.env.MODE === DESKTOP_MODE
}

/**
 * True in the desktop app and in the phone app: the SPA is bundled in the
 * application instead of being served by the server, so nothing is
 * same-origin with the API and the native side makes the requests.
 */
export function isNativeApp(): boolean {
  return isDesktop() || import.meta.env.MODE === MOBILE_MODE
}

/**
 * Origin of the server. On the web it is the page's own origin. A native
 * app is built for one server: `VITE_SERVER_URL` when given, else the local
 * server in development and the app domain of the brand otherwise.
 */
export function serverOrigin(): string {
  if (!isNativeApp()) return window.location.origin
  const configured = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  return import.meta.env.DEV ? DESKTOP_DEV_SERVER : `https://${brand.appDomain}`
}
