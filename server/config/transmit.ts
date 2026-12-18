import { defineConfig } from '@adonisjs/transmit'

/**
 * Real-time signals of the SPA (per-user channel, `RealtimeMessage`).
 * In-process transport: docker/docker-compose.prod.yml runs one server
 * instance. Several instances would need the Redis transport (issue #225).
 */
export default defineConfig({
  /** Keeps the stream open through proxies that cut idle connections. */
  pingInterval: '30s',
  transport: null,
})
