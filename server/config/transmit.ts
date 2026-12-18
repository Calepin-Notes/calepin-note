import env from '#start/env'
import logger from '@adonisjs/core/services/logger'
import { defineConfig } from '@adonisjs/transmit'
import { postgres } from '#transports/postgres_transport'

/**
 * Real-time signals of the SPA (per-user channel, `RealtimeMessage`).
 * `TRANSMIT_TRANSPORT=postgres` relays them between several server
 * instances through PostgreSQL LISTEN/NOTIFY (issue #225); the default,
 * `memory`, keeps them inside one process.
 */
const relayThroughPostgres = env.get('TRANSMIT_TRANSPORT', 'memory') === 'postgres'

export default defineConfig({
  /** Keeps the stream open through proxies that cut idle connections. */
  pingInterval: '30s',
  transport: relayThroughPostgres
    ? {
        driver: postgres({
          connection: {
            host: env.get('DB_HOST'),
            port: env.get('DB_PORT'),
            user: env.get('DB_USER'),
            password: env.get('DB_PASSWORD'),
            database: env.get('DB_DATABASE'),
            application_name: 'calepin-transmit',
          },
          // The logger service is set once the app has booted, before any use.
          logger: () => logger,
        }),
      }
    : null,
})
