import env from '#start/env'
import pg from 'pg'
import { defineConfig } from '@adonisjs/lucid'

/**
 * bigint columns (sync_seq, storage_used_bytes) stay far below 2^53: parse
 * them as numbers instead of strings.
 */
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value))

const dbConfig = defineConfig({
  connection: 'pg',
  connections: {
    pg: {
      client: 'pg',
      connection: {
        host: env.get('DB_HOST'),
        port: env.get('DB_PORT'),
        user: env.get('DB_USER'),
        password: env.get('DB_PASSWORD'),
        database: env.get('DB_DATABASE'),
      },
      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },
      schemaGeneration: {
        enabled: true,
        rulesPaths: ['./database/schema_rules.js'],
      },
      /**
       * Query logs would contain note contents: keep disabled.
       */
      debug: false,
    },
  },
})

export default dbConfig
