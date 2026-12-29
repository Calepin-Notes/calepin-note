import { test } from '@japa/runner'
import type { BaseMail } from '@adonisjs/mail'
import { DateTime } from 'luxon'
import User from '#models/user'
import AccountDeletionMail from '#mails/account_deletion_mail'
import AuthLinkMail from '#mails/auth_link_mail'
import EmailChangeMail from '#mails/email_change_mail'
import EmailChangedNoticeMail from '#mails/email_changed_notice_mail'

const link = 'https://app.example.test/open?token=abc'
/** Never saved: the mails only read its fields. */
const user = new User().merge({
  email: 'alice@example.test',
  locale: 'fr',
  timeZone: 'Europe/Paris',
})

const mails: Record<string, () => BaseMail> = {
  'address verification': () => new AuthLinkMail(user, 'verify', link),
  'password reset': () => new AuthLinkMail(user, 'reset', link),
  'account deletion': () => new AccountDeletionMail(user, DateTime.utc(2027, 1, 11), link),
  'e-mail change': () => new EmailChangeMail(user, 'new@example.test', link),
  'e-mail changed': () => new EmailChangedNoticeMail(user, 'old@example.test', link),
}

test.group('Every transactional e-mail', () => {
  for (const [name, create] of Object.entries(mails)) {
    test(`${name}: its subject as title, its address in plain, its logo`, async ({ assert }) => {
      const mail = create()

      await mail.build()

      const { subject, html } = mail.message.toJSON().message
      const title = /<title>([^<]+)<\/title>/.exec(String(html))?.[1]
      assert.equal(title?.replaceAll('&#39;', "'"), subject)
      mail.message.assertHtmlIncludes(`>${link}</a>`)
      mail.message.assertHtmlIncludes('copiez cette adresse')
      mail.message.assertHtmlIncludes('/email-logo.png')
    })
  }
})
