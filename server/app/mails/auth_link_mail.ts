import { BaseMail } from '@adonisjs/mail'
import i18nManager from '@adonisjs/i18n/services/main'
import { brand } from '@calepin/shared/brand'
import type User from '#models/user'
import { mailChrome } from '#helpers/mail_chrome'
import { renderMailHtml, renderMailText, type MailContent } from '#helpers/mail_layout'

export type AuthLinkKind = 'verify' | 'reset'

/**
 * E-mail carrying a single-use link (address verification or password
 * reset), written in the user's language.
 */
export default class AuthLinkMail extends BaseMail {
  constructor(
    private user: User,
    readonly kind: AuthLinkKind,
    readonly link: string
  ) {
    super()
  }

  prepare() {
    const i18n = i18nManager.locale(this.user.locale)
    const t = (key: string) => i18n.t(`emails.${this.kind}.${key}`, { brand: brand.name })
    const content: MailContent = {
      subject: t('subject'),
      locale: this.user.locale,
      heading: t('heading'),
      paragraphs: [t('intro'), t('expiry')],
      action: { label: t('action'), url: this.link },
      footer: t('footer'),
    }
    this.message
      .to(this.user.email)
      .subject(content.subject)
      .html(renderMailHtml(content, mailChrome(i18n)))
      .text(renderMailText(content))
  }
}
