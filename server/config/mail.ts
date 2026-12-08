import env from '#start/env'
import { brand } from '@calepin/shared/brand'
import { defineConfig, transports } from '@adonisjs/mail'

const smtpUser = env.get('SMTP_USERNAME')
const smtpPassword = env.get('SMTP_PASSWORD')

const mailConfig = defineConfig({
  default: env.get('MAIL_MAILER'),

  /**
   * Sender identity comes from the brand file, so renaming the product
   * renames the e-mails too.
   */
  from: {
    address: brand.mailFrom.address,
    name: brand.mailFrom.name,
  },

  mailers: {
    /**
     * Development: Mailpit (see docker/docker-compose.yml).
     */
    smtp: transports.smtp({
      host: env.get('SMTP_HOST', '127.0.0.1'),
      port: env.get('SMTP_PORT', 1025),
      ...(smtpUser && smtpPassword
        ? { auth: { type: 'login' as const, user: smtpUser, pass: smtpPassword } }
        : {}),
    }),

    /**
     * Production provider.
     */
    resend: transports.resend({
      key: env.get('RESEND_API_KEY', ''),
      baseUrl: 'https://api.resend.com',
    }),
  },
})

export default mailConfig

declare module '@adonisjs/mail/types' {
  export interface MailersList extends InferMailers<typeof mailConfig> {}
}
