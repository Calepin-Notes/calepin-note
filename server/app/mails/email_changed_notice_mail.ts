import { BaseMail } from '@adonisjs/mail'
import i18nManager from '@adonisjs/i18n/services/main'
import { brand } from '@calepin/shared/brand'
import type User from '#models/user'
import { mailChrome } from '#helpers/mail_chrome'
import { renderMailHtml, renderMailText, type MailContent } from '#helpers/mail_layout'

/**
 * Notice sent to the previous address once an e-mail change is confirmed,
 * in the account's language, with a way to take the account back.
 */
export default class EmailChangedNoticeMail extends BaseMail {
  constructor(
    private user: User,
    readonly previousEmail: string,
    readonly resetLink: string
  ) {
    super()
  }

  prepare() {
    const i18n = i18nManager.locale(this.user.locale)
    const t = (key: string) =>
      i18n.t(`emails.emailChanged.${key}`, { brand: brand.name, email: this.user.email })
    const content: MailContent = {
      subject: t('subject'),
      locale: this.user.locale,
      heading: t('heading'),
      paragraphs: [t('intro'), t('warning')],
      action: { label: t('action'), url: this.resetLink },
      footer: t('footer'),
    }
    this.message
      .to(this.previousEmail)
      .subject(content.subject)
      .html(renderMailHtml(content, mailChrome(i18n)))
      .text(renderMailText(content))
  }
}
