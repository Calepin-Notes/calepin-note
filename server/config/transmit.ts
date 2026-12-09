import { defineConfig } from '@adonisjs/transmit'

/**
 * Real-time signals of the SPA (per-user channel, `RealtimeMessage`).
 * In-process transport: one server instance only. Several instances need
 * the Redis transport (phase 16).
 */
export default defineConfig({
  /** Keeps the stream open through proxies that cut idle connections. */
  pingInterval: '30s',
  transport: null,
})
