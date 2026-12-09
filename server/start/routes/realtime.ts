import transmit from '@adonisjs/transmit/services/main'
import { middleware } from '#start/kernel'

/** Route names, by Transmit route pattern (SSE stream, subscribe, unsubscribe). */
const routeNames: Record<string, string> = {
  '__transmit/events': 'realtime.events',
  '__transmit/subscribe': 'realtime.subscribe',
  '__transmit/unsubscribe': 'realtime.unsubscribe',
}

/**
 * Transmit SSE routes, all behind the session: a signed-out client cannot
 * even open a stream. Subscribe and unsubscribe are POSTs checked for CSRF
 * like any other. The SPA fallback imports this file first: these routes
 * must exist before its catch-all GET.
 */
transmit.registerRoutes((route) => {
  route.use(middleware.auth({ guards: ['web'] }))
  const name = routeNames[route.getPattern().replace(/^\//, '')]
  if (name) route.as(name)
})
