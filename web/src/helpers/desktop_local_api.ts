import type { LocalApiAnswer, LocalApiRequest } from './local_api_routes'

/**
 * The desktop app's local HTTP server (SPEC §8.10), as the SPA sees it:
 * the native side (desktop/src-tauri/src/local_api.rs) listens, checks the
 * token and hands each request over; the main window answers it.
 */

/** Event of a request (`REQUEST_EVENT` on the native side). */
export const LOCAL_API_REQUEST_EVENT = 'local-api:request'

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const localApiCommands = {
  start: 'local_api_start',
  stop: 'local_api_stop',
  respond: 'local_api_respond',
  token: 'local_api_token',
  newToken: 'local_api_new_token',
} as const

/** Why the server could not start, as the settings explain it. */
export const localApiFailures = ['port_in_use', 'bind_failed', 'invalid_port', 'unknown'] as const
export type LocalApiFailure = (typeof localApiFailures)[number]

/** The failure a rejected start reports (the native side rejects with its code). */
export function localApiFailure(error: unknown): LocalApiFailure {
  return localApiFailures.find((failure) => failure === error) ?? 'unknown'
}

/** What the SPA asks of the native side. */
export interface LocalApiNative {
  /** Starts listening on `port` (already there: nothing changes; another port: the server moves); rejects with a failure code. */
  start(port: number): Promise<void>
  stop(): Promise<void>
  /** The token, made on first use. */
  token(): Promise<string>
  /** A new token; the old one stops working. */
  newToken(): Promise<string>
  /** Follows the requests; resolves to the function that stops following them. */
  listen(handler: (request: LocalApiRequest) => void): Promise<() => void>
  respond(id: number, answer: LocalApiAnswer): Promise<void>
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>

async function invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const core = await import('@tauri-apps/api/core')
  return (core.invoke as Invoke)(command, args)
}

/** The Tauri APIs, loaded on demand: the web bundle never runs Tauri code. */
export const tauriLocalApi: LocalApiNative = {
  async start(port) {
    await invoke(localApiCommands.start, { port })
  },
  async stop() {
    await invoke(localApiCommands.stop)
  },
  async token() {
    return String(await invoke(localApiCommands.token))
  },
  async newToken() {
    return String(await invoke(localApiCommands.newToken))
  },
  async listen(handler) {
    const { listen } = await import('@tauri-apps/api/event')
    return listen<LocalApiRequest>(LOCAL_API_REQUEST_EVENT, (event) => handler(event.payload))
  },
  async respond(id, answer) {
    await invoke(localApiCommands.respond, { answer: { id, ...answer } })
  },
}

/**
 * The local server of the desktop app; `null` in the web build. The mode
 * is compared in place, with a literal: only then does the web build drop
 * the Tauri imports (see main.ts).
 */
export function desktopLocalApi(): LocalApiNative | null {
  return import.meta.env.MODE === 'desktop' ? tauriLocalApi : null
}
