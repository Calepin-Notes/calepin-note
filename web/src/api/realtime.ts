import { Transmit } from '@adonisjs/transmit-client'
import { userChannel, type RealtimeMessage } from '@calepin/shared'
import { isDesktop, serverOrigin } from '@/api/server_url'
import { csrfHeaders } from '@/api/transport'
import { newId } from '@/helpers/clock'

/** An open real-time connection; `close()` ends it. */
export interface RealtimeConnection {
  close(): void
}

/**
 * Listens to the signals of the signed-in user's channel (SSE, Transmit).
 * The session cookie authenticates the stream; the subscribe and
 * unsubscribe POSTs carry the CSRF header. Best effort: a failure only
 * means the app keeps its periodic pulls. The desktop app has no stream
 * yet: an `EventSource` cannot leave through its HTTP transport.
 */
export function connectRealtime(
  userId: string,
  onMessage: (message: RealtimeMessage) => void
): RealtimeConnection {
  // No EventSource (old runtime, some test environments): periodic pulls only.
  if (typeof EventSource === 'undefined' || isDesktop()) return { close: () => undefined }
  const withCsrf = (request: Request) => {
    for (const [name, value] of Object.entries(csrfHeaders())) request.headers.set(name, value)
  }
  const transmit = new Transmit({
    baseUrl: serverOrigin(),
    // crypto.randomUUID needs a secure context; UUID v7 works everywhere.
    uidGenerator: newId,
    beforeSubscribe: withCsrf,
    beforeUnsubscribe: withCsrf,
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
