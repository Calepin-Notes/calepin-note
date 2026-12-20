import { brand } from '@calepin/shared/brand'

/** Vite mode of the desktop (Tauri) build, see vite.config.ts. */
export const DESKTOP_MODE = 'desktop'

/** Server the desktop app talks to during development (`pnpm dev`). */
export const DESKTOP_DEV_SERVER = 'http://localhost:3333'

/**
 * True in the desktop app: the SPA is bundled in the application instead of
 * being served by the server, so nothing is same-origin with the API.
 */
export function isDesktop(): boolean {
  return import.meta.env.MODE === DESKTOP_MODE
}

/**
 * Origin of the server. On the web it is the page's own origin. The desktop
 * app is built for one server: `VITE_SERVER_URL` when given, else the local
 * server in development and the app domain of the brand otherwise.
 */
export function serverOrigin(): string {
  if (!isDesktop()) return window.location.origin
  const configured = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  return import.meta.env.DEV ? DESKTOP_DEV_SERVER : `https://${brand.appDomain}`
}
