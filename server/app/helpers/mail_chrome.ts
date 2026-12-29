import type { I18n } from '@adonisjs/i18n'
import env from '#start/env'
import type { MailChrome } from '#helpers/mail_layout'
import { appLink } from '#helpers/urls'

/** The kit's logo as a PNG, served with the app (`web/public/`). */
export const mailLogoPath = '/email-logo.png'

/** What surrounds the content of every e-mail, in the language of `i18n`. */
export function mailChrome(i18n: Pick<I18n, 't'>): MailChrome {
  return {
    logoUrl: appLink(env.get('APP_URL'), mailLogoPath),
    linkHint: i18n.t('emails.layout.linkHint'),
  }
}
