import { Transmit } from '@adonisjs/transmit-client'
import { userChannel, type RealtimeMessage } from '@calepin/shared'
import { serverOrigin } from '@/api/server_url'
import { csrfHeaders, httpFetch } from '@/api/transport'
import { TransportEventSource } from '@/api/transport_event_source'
import { newId } from '@/helpers/clock'

/** An open real-time connection; `close()` ends it. */
export interface RealtimeConnection {
  close(): void
}

type TransmitOptions = ConstructorParameters<typeof Transmit>[0]
/** Transmit's HTTP client: its class is not exported (and is nominal, it has private fields). */
type TransmitHttpClient = ReturnType<NonNullable<TransmitOptions['httpClientFactory']>>

/**
 * Subscribe and unsubscribe POSTs sent through the desktop transport, which
 * carries the session cookie and the CSRF header (a bare `fetch` from the
 * webview reaches the server with neither).
 */
export function transportHttpClient(baseUrl: string, uid: string): TransmitHttpClient {
  const client = {
    createRequest: (path: string, body: Record<string, unknown>) =>
      new Request(baseUrl + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, ...body }),
      }),
    send: async (request: Request) =>
      httpFetch(new URL(request.url).pathname, {
        method: request.method,
        headers: request.headers,
        body: await request.text(),
      }),
  }
  return client as unknown as TransmitHttpClient
}

/** The SSE stream read through the desktop transport instead of a browser `EventSource`. */
export function transportEventSource(url: string | URL): EventSource {
  const { pathname, search } = new URL(url)
  const source = new TransportEventSource((signal) =>
    httpFetch(pathname + search, { headers: { Accept: 'text/event-stream' }, signal })
  )
  // Transmit only uses addEventListener (open, message, error) and close().
  return source as unknown as EventSource
}

/**
 * Listens to the signals of the signed-in user's channel (SSE, Transmit).
 * The session cookie authenticates the stream; the subscribe and
 * unsubscribe POSTs carry the CSRF header. Best effort: a failure only
 * means the app keeps its periodic pulls. In the desktop app the stream and
 * the POSTs go through the native transport (`api_fetch` command): an
 * `EventSource` cannot leave through it. `onReconnected` runs each time the
 * channel is subscribed to again: what was sent meanwhile is lost.
 */
export function connectRealtime(
  userId: string,
  onMessage: (message: RealtimeMessage) => void,
  onReconnected: () => void = () => undefined
): RealtimeConnection {
  // Compared in place with a literal (DESKTOP_MODE), as in transport.ts.
  const native = import.meta.env.MODE === 'desktop' || import.meta.env.MODE === 'mobile'
  // No EventSource (old runtime, some test environments): periodic pulls only.
  if (!native && typeof EventSource === 'undefined') return { close: () => undefined }
  const withCsrf = (request: Request) => {
    for (const [name, value] of Object.entries(csrfHeaders())) request.headers.set(name, value)
  }
  let subscribed = false
  const transmit = new Transmit({
    baseUrl: serverOrigin(),
    // crypto.randomUUID needs a secure context; UUID v7 works everywhere.
    uidGenerator: newId,
    beforeSubscribe: withCsrf,
    beforeUnsubscribe: withCsrf,
    onSubscription: () => {
      if (subscribed) onReconnected()
      subscribed = true
    },
    ...(native ? { eventSourceFactory: transportEventSource, httpClientFactory: transportHttpClient } : {}),
  })
  const subscription = transmit.subscription(userChannel(userId))
  subscription.onMessage<RealtimeMessage>(onMessage)
  subscription.create().catch(() => undefined)
  return {
    close() {
      subscription.delete().catch(() => undefined)
      transmit.close()
    },
  }
}
