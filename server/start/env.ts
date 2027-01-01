/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| Validates environment variables at boot. The app refuses to start when a
| required variable is missing or invalid.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  REGISTRATION_OPEN: Env.schema.boolean(),
  // Comma-separated addresses that features waiting for a verified e-mail let through
  EMAIL_VERIFICATION_EXEMPT: Env.schema.string.optional(),

  // Session and CSRF
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),
  CSRF_ENABLED: Env.schema.boolean(),

  // Database
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),

  // Mail
  MAIL_MAILER: Env.schema.enum(['smtp', 'resend'] as const),
  SMTP_HOST: Env.schema.string.optional(),
  SMTP_PORT: Env.schema.number.optional(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.string.optional(),
  RESEND_API_KEY: Env.schema.string.optional(),
  // Sender of the e-mails (default: the brand's), on a domain the provider has verified
  MAIL_FROM_ADDRESS: Env.schema.string.optional({ format: 'email' }),
  MAIL_FROM_NAME: Env.schema.string.optional(),

  // Further origins the web app may call (Content-Security-Policy connect-src), comma-separated:
  // an AI provider at an address of one's own (issue #133)
  CSP_CONNECT_EXTRA: Env.schema.string.optional(),

  // Reverse proxy: comma-separated addresses, ranges or proxy-addr names trusted for X-Forwarded-For
  TRUSTED_PROXIES: Env.schema.string.optional(),

  // Rate limiting
  LIMITER_STORE: Env.schema.enum(['database', 'memory'] as const),
  REGISTRATION_LIMIT_PER_HOUR: Env.schema.number.optional(),
  AUTH_LIMIT_PER_MINUTE: Env.schema.number.optional(),
  EMAILS_LIMIT_PER_15_MINUTES: Env.schema.number.optional(),
  TWO_FACTOR_LIMIT_PER_MINUTE: Env.schema.number.optional(),

  // Attachments: directory of the stored files (relative to the server root)
  ATTACHMENTS_DIR: Env.schema.string.optional(),

  // Backups (issue #220): local directory (default storage/backups, /backups in the image)
  // and an optional off-site rclone destination such as `offsite:calepin`
  BACKUP_DIR: Env.schema.string.optional(),
  BACKUP_RCLONE_REMOTE: Env.schema.string.optional(),

  // Real-time signals between several server instances (issue #225): `postgres`
  // relays them through LISTEN/NOTIFY; `memory` (default) keeps them in one process
  TRANSMIT_TRANSPORT: Env.schema.enum.optional(['memory', 'postgres'] as const),

  // Payment of the paid plan (issue #503): all four or none (`config/billing.ts`)
  STRIPE_SECRET_KEY: Env.schema.string.optional(),
  STRIPE_WEBHOOK_SECRET: Env.schema.string.optional(),
  STRIPE_PRICE_MONTHLY: Env.schema.string.optional(),
  STRIPE_PRICE_YEARLY: Env.schema.string.optional(),
})
