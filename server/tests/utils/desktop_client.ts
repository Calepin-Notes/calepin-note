import app from '@adonisjs/core/services/app'
import encryption from '@adonisjs/core/services/encryption'
import ShieldMiddleware from '@adonisjs/shield/shield_middleware'
import type { ShieldConfig } from '@adonisjs/shield/types'
import type { Group } from '@japa/runner/core'
import env from '#start/env'

/** Origin of the SPA bundled in the desktop app (Tauri custom protocol). */
export const DESKTOP_ORIGIN = 'tauri://localhost'

const XSRF_COOKIE = 'XSRF-TOKEN'

/**
 * The test environment turns CSRF off; the desktop contract is about CSRF,
 * so these groups run with the production setting.
 */
export function enableCsrf(group: Group) {
  group.each.setup(() => {
    const config = app.config.get<ShieldConfig>('shield')
    app.container.swap(
      ShieldMiddleware,
      () =>
        new ShieldMiddleware(
          { ...config, csrf: { ...config.csrf, enabled: true } },
          encryption.use()
        )
    )
    return () => app.container.restore(ShieldMiddleware)
  })
}

/**
 * What the desktop app's HTTP client does, outside any browser (hence a
 * plain `fetch` rather than the Japa client, which manages the session
 * cookie itself): it keeps the raw cookies of each answer in a jar, sends
 * them back with the webview's `Origin`, and echoes the XSRF-TOKEN cookie
 * as a header on state-changing requests (see web/src/api/transport.ts).
 */
export class DesktopClient {
  #jar = new Map<string, string>()
  #baseUrl = `http://${env.get('HOST')}:${env.get('PORT')}`

  /** Decoded value of the CSRF cookie, as the SPA reads it from `Set-Cookie`. */
  get xsrfToken(): string | null {
    const raw = this.#jar.get(XSRF_COOKIE)
    return raw ? decodeURIComponent(raw) : null
  }

  /** Drops the session cookie: the server sees a new visitor, with a new CSRF secret. */
  forgetSession(): void {
    for (const name of [...this.#jar.keys()]) if (name !== XSRF_COOKIE) this.#jar.delete(name)
  }

  /** Sends this CSRF token from now on (encoded as the cookie carries it). */
  useXsrfToken(token: string | null): void {
    if (token === null) this.#jar.delete(XSRF_COOKIE)
    else this.#jar.set(XSRF_COOKIE, encodeURIComponent(token))
  }

  get(path: string): Promise<Response> {
    return this.#send(path, { method: 'GET' })
  }

  post(path: string, body: object, { csrf = true } = {}): Promise<Response> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (csrf && this.xsrfToken) headers['X-XSRF-TOKEN'] = this.xsrfToken
    return this.#send(path, { method: 'POST', headers, body: JSON.stringify(body) })
  }

  async #send(path: string, init: RequestInit): Promise<Response> {
    const response = await fetch(this.#baseUrl + path, {
      ...init,
      redirect: 'manual',
      headers: {
        ...init.headers,
        Accept: 'application/json',
        Origin: DESKTOP_ORIGIN,
        Cookie: [...this.#jar].map(([name, value]) => `${name}=${value}`).join('; '),
      },
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0]!
      const separator = pair.indexOf('=')
      this.#jar.set(pair.slice(0, separator).trim(), pair.slice(separator + 1))
    }
    return response
  }
}
