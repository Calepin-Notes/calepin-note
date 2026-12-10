import { readCookie, readSetCookie } from '@/helpers/cookies'
import { isDesktop, serverOrigin } from '@/api/server_url'

const XSRF_COOKIE = 'XSRF-TOKEN'
const XSRF_HEADER = 'X-XSRF-TOKEN'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Any cheap GET works: every answer of the server carries the CSRF cookie. */
const CSRF_BOOTSTRAP_PATH = '/api/auth/me'

/**
 * Desktop only. The webview cannot read the server's cookies (another
 * origin, and the requests leave from the Rust side), so the CSRF token is
 * taken from the `Set-Cookie` of each answer and kept in memory.
 */
let desktopXsrf: string | null = null

/** The GET that fetches the first token, shared by the requests waiting for it. */
let csrfBootstrap: Promise<void> | null = null

/** For tests. */
export function resetDesktopCsrf(): void {
  desktopXsrf = null
  csrfBootstrap = null
}

/**
 * CSRF header of a state-changing request (empty when there is no token
 * yet): from the XSRF-TOKEN cookie on the web, from the last answer of the
 * server in the desktop app.
 */
export function csrfHeaders(): Record<string, string> {
  const xsrf = isDesktop() ? desktopXsrf : readCookie(document.cookie, XSRF_COOKIE)
  return xsrf ? { [XSRF_HEADER]: xsrf } : {}
}

async function desktopFetch(path: string, init: RequestInit): Promise<Response> {
  // Loaded on demand: the web bundle never runs Tauri code.
  const { fetch: nativeFetch } = await import('@tauri-apps/plugin-http')
  const response = await nativeFetch(serverOrigin() + path, init)
  const xsrf = readSetCookie(response.headers.getSetCookie(), XSRF_COOKIE)
  if (xsrf !== undefined) desktopXsrf = xsrf
  return response
}

/** One GET for all the requests that start without a token (fresh launch). */
function bootstrapCsrf(): Promise<void> {
  csrfBootstrap ??= desktopFetch(CSRF_BOOTSTRAP_PATH, { headers: { Accept: 'application/json' } })
    .then(() => undefined)
    .finally(() => {
      csrfBootstrap = null
    })
  return csrfBootstrap
}

/**
 * The single door to the server. On the web: a same-origin `fetch` with the
 * session cookie. In the desktop app: the request goes through the Tauri
 * HTTP plugin, which keeps the session cookie on the Rust side and is bound
 * to the server's URL; the CSRF header is added here for state-changing
 * methods, after one GET when no token is known yet (fresh launch).
 */
export async function httpFetch(path: string, init: RequestInit = {}): Promise<Response> {
  // The mode is compared in place, with a literal (DESKTOP_MODE): only then
  // does the web build drop everything below, the Tauri code included.
  if (import.meta.env.MODE !== 'desktop') return fetch(path, { ...init, credentials: 'same-origin' })

  const method = (init.method ?? 'GET').toUpperCase()
  if (SAFE_METHODS.has(method)) return desktopFetch(path, init)
  if (desktopXsrf === null) await bootstrapCsrf()
  const headers = new Headers(init.headers)
  for (const [name, value] of Object.entries(csrfHeaders())) headers.set(name, value)
  return desktopFetch(path, { ...init, headers })
}
