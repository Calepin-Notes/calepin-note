import type { Page } from '@playwright/test'

/** A call the SPA made to the native side. */
export interface NativeCall {
  command: string
  args: unknown
}

/**
 * Plays the native side of the desktop app for the desktop build of the SPA
 * opened in a browser: `api_fetch` is a plain `fetch` (the preview server
 * proxies the API), the session cookie staying the browser's. Every other
 * command gives its entry of `answers`, or nothing; `{ base64 }` stands for
 * the bytes of a binary answer. The files of the
 * `userfiles` scheme are asked from `/userfiles/`, for a `page.route`. Call
 * it before the first `goto`.
 */
export async function playNativeSide(page: Page, answers: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript((answers) => {
    type Callback = (message: unknown) => void
    const callbacks = new Map<number, Callback>()
    const requests = new Map<number, AbortController>()
    const calls: { command: string; args: unknown }[] = []
    let nextId = 1

    /** The request of an `api_fetch` message: head length, JSON head, body (web/src/api/native_fetch.ts). */
    function decode(message: Uint8Array) {
      const length = new DataView(message.buffer, message.byteOffset).getUint32(0)
      const head = JSON.parse(new TextDecoder().decode(message.slice(4, 4 + length))) as {
        method: string
        path: string
        headers: [string, string][]
        channel: string
      }
      return { head, body: message.slice(4 + length) }
    }

    async function apiFetch(message: Uint8Array): Promise<unknown> {
      const { head, body } = decode(message)
      const channel = Number(head.channel.split(':')[1])
      const abort = new AbortController()
      requests.set(channel, abort)
      const response = await fetch(head.path, {
        method: head.method,
        headers: head.headers,
        body: body.length > 0 ? body : undefined,
        signal: abort.signal,
      })
      let index = 0
      const send = (payload: unknown) => callbacks.get(channel)?.({ index: index++, message: payload })
      void (async () => {
        const reader = response.body?.getReader()
        for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
          send(chunk.value.slice().buffer)
        }
        send({ end: true })
      })().catch((error: unknown) => send({ error: String(error) }))
      // The CSRF cookie is the one the native side hands over.
      const xsrf = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))
      return {
        status: response.status,
        statusText: response.statusText,
        headers: [...response.headers, ...(xsrf ? [['set-cookie', xsrf]] : [])],
      }
    }

    const internals = {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
      transformCallback(callback: Callback): number {
        callbacks.set(nextId, callback)
        return nextId++
      },
      unregisterCallback: (id: number) => callbacks.delete(id),
      convertFileSrc: (path: string, scheme?: string) =>
        scheme === 'userfiles' ? `/userfiles/${path}` : path,
      async invoke(command: string, args: unknown): Promise<unknown> {
        if (command === 'api_fetch') return apiFetch(args as Uint8Array)
        if (command === 'api_fetch_cancel') {
          requests.get((args as { channel: number }).channel)?.abort()
          return null
        }
        calls.push({ command, args })
        const answer = answers[command] ?? null
        const binary = (answer as { base64?: string } | null)?.base64
        return binary === undefined ? answer : Uint8Array.from(atob(binary), (c) => c.charCodeAt(0)).buffer
      },
    }
    Object.assign(window, { __TAURI_INTERNALS__: internals, nativeCalls: calls })
  }, answers)
}

/** What the SPA asked of the native side with `command`, since the page loaded. */
export async function nativeCalls(page: Page, command: string): Promise<unknown[]> {
  const calls = await page.evaluate(() => (window as unknown as { nativeCalls: NativeCall[] }).nativeCalls)
  return calls.filter((call) => call.command === command).map((call) => call.args)
}
