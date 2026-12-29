import type { DateTime } from 'luxon'
import { BaseMail } from '@adonisjs/mail'
import i18nManager from '@adonisjs/i18n/services/main'
import { defaultLocale, isLocale } from '@calepin/shared'
import { brand } from '@calepin/shared/brand'
import type User from '#models/user'
import { formatPurgeDate } from '#helpers/account_deletion'
import { mailChrome } from '#helpers/mail_chrome'
import { renderMailHtml, renderMailText, type MailContent } from '#helpers/mail_layout'

/**
 * Confirmation of an account deletion (SPEC §9), in the user's language:
 * the purge date, in the account's time zone, and how to cancel (sign in
 * before it).
 */
export default class AccountDeletionMail extends BaseMail {
  constructor(
    private user: User,
    readonly purgeAt: DateTime,
    readonly signInLink: string
  ) {
    super()
  }

  prepare() {
    const locale = isLocale(this.user.locale) ? this.user.locale : defaultLocale
    const i18n = i18nManager.locale(locale)
    const date = formatPurgeDate(this.purgeAt, locale, this.user.timeZone)
    const t = (key: string) => i18n.t(`emails.accountDeletion.${key}`, { brand: brand.name, date })
    const content: MailContent = {
      subject: t('subject'),
      locale,
      heading: t('heading'),
      paragraphs: [t('intro'), t('purge'), t('cancel')],
      action: { label: t('action'), url: this.signInLink },
      footer: t('footer'),
    }
    this.message
      .to(this.user.email)
      .subject(content.subject)
      .html(renderMailHtml(content, mailChrome(i18n)))
      .text(renderMailText(content))
  }
}
