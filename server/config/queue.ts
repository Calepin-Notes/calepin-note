import { defineConfig, drivers } from '@adonisjs/queue'

/**
 * Background jobs and their schedules (`start/scheduler.ts`), stored in
 * PostgreSQL: no Redis to run. The worker is its own process
 * (`node ace queue:work`, the `worker` service of docker-compose.prod.yml).
 */
export default defineConfig({
  default: 'database',

  adapters: {
    database: drivers.database(),
  },

  worker: {
    concurrency: 1,
    /**
     * Only daily jobs for now: one look at the tables every 30 s is plenty
     * (the default 2 s would query the database for nothing).
     */
    idleDelay: '30s',
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})
