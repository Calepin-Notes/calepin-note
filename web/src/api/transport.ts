import { readCookie, readSetCookie, setCookiesOf } from '@/helpers/cookies'
import { toApiError } from '@/api/errors'
import { isNativeApp } from '@/api/server_url'
import { untilAborted } from '@/helpers/abort'

const XSRF_COOKIE = 'XSRF-TOKEN'
const XSRF_HEADER = 'X-XSRF-TOKEN'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** Code of the server's answer to a missing or stale CSRF token (403). */
const BAD_CSRF_TOKEN = 'E_BAD_CSRF_TOKEN'

/** Any cheap GET works: every answer of the server carries the CSRF cookie. */
const CSRF_BOOTSTRAP_PATH = '/api/auth/me'

/**
 * Native apps only (desktop, phone). The webview cannot read the server's cookies (they stay on
 * the Rust side, the session cookie in the keychain), so the CSRF token is
 * taken from the `Set-Cookie` of each answer, the one cookie the native
 * side forwards, and kept in memory.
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
 * server in a native app.
 */
export function csrfHeaders(): Record<string, string> {
  const xsrf = isNativeApp() ? desktopXsrf : readCookie(document.cookie, XSRF_COOKIE)
  return xsrf ? { [XSRF_HEADER]: xsrf } : {}
}

async function desktopFetch(path: string, init: RequestInit): Promise<Response> {
  // Loaded on demand: the web bundle never runs Tauri code.
  const { nativeFetch } = await import('@/api/native_fetch')
  const response = await nativeFetch(path, init)
  const xsrf = readSetCookie(setCookiesOf(response.headers), XSRF_COOKIE)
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
 * A state-changing request with the CSRF header (fetching a token first when
 * none is known). Aborted while it waits for the token, it leaves the shared
 * GET to the other requests.
 */
async function sendWithCsrf(path: string, init: RequestInit): Promise<{ response: Response; sentToken: string | null }> {
  if (desktopXsrf === null) await untilAborted(bootstrapCsrf(), init.signal)
  const sentToken = desktopXsrf
  const headers = new Headers(init.headers)
  for (const [name, value] of Object.entries(csrfHeaders())) headers.set(name, value)
  return { response: await desktopFetch(path, { ...init, headers }), sentToken }
}

/** The server refused the CSRF token (its session changed since the token was read). */
async function isCsrfRefusal(response: Response): Promise<boolean> {
  if (response.status !== 403) return false
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null)
  return toApiError(response.status, body).code === BAD_CSRF_TOKEN
}

/**
 * The single door to the server. On the web: a same-origin `fetch` with the
 * session cookie. In the desktop app: the request goes through the app's
 * `api_fetch` command (`native_fetch.ts`), which keeps the session cookie on
 * the Rust side and only reaches the server the app is built for; the CSRF header is added here for state-changing
 * methods, after one GET when no token is known yet (fresh launch). A token
 * the server no longer accepts (session expired while the app was open) is
 * replaced by the one its refusal carries, and the request sent once more.
 */
export async function httpFetch(path: string, init: RequestInit = {}): Promise<Response> {
  // The mode is compared in place, with a literal (DESKTOP_MODE): only then
  // does the web build drop everything below, the Tauri code included.
  if (import.meta.env.MODE !== 'desktop' && import.meta.env.MODE !== 'mobile') {
    return fetch(path, { ...init, credentials: 'same-origin' })
  }

  const method = (init.method ?? 'GET').toUpperCase()
  if (SAFE_METHODS.has(method)) return desktopFetch(path, init)
  const { response, sentToken } = await sendWithCsrf(path, init)
  if (!(await isCsrfRefusal(response))) return response
  // No fresh token in the refusal: fetch one rather than send the stale one again.
  if (desktopXsrf === sentToken) desktopXsrf = null
  return (await sendWithCsrf(path, init)).response
}
