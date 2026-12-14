import { test } from '@japa/runner'
import { brand } from '@calepin/shared/brand'
import User from '#models/user'
import EmailChangeMail from '#mails/email_change_mail'
import EmailChangedNoticeMail from '#mails/email_changed_notice_mail'

/** A user that is never saved: mails only read their fields. */
function userOf(email: string, locale: 'fr' | 'en'): User {
  return new User().merge({ email, locale })
}

test.group('EmailChangeMail', () => {
  test('goes to the new address with the confirmation link', async () => {
    const mail = new EmailChangeMail(
      userOf('old@example.test', 'en'),
      'new@example.test',
      'https://app.example.test/confirm-email-change?token=abc'
    )

    await mail.build()

    mail.message.assertTo('new@example.test')
    mail.message.assertSubject(`Confirm your new email address for ${brand.name}`)
    mail.message.assertTextIncludes('https://app.example.test/confirm-email-change?token=abc')
  })

  test("is written in the account's language", async () => {
    const mail = new EmailChangeMail(
      userOf('old@example.test', 'fr'),
      'new@example.test',
      'https://app.example.test/confirm-email-change?token=abc'
    )

    await mail.build()

    mail.message.assertSubject(`Confirmez votre nouvelle adresse e-mail pour ${brand.name}`)
    mail.message.assertHtmlIncludes('lang="fr"')
  })
})

test.group('EmailChangedNoticeMail', () => {
  test('goes to the previous address and names the new one', async () => {
    const mail = new EmailChangedNoticeMail(
      userOf('new@example.test', 'en'),
      'old@example.test',
      'https://app.example.test/forgot-password'
    )

    await mail.build()

    mail.message.assertTo('old@example.test')
    mail.message.assertTextIncludes('new@example.test')
    mail.message.assertTextIncludes('https://app.example.test/forgot-password')
  })

  test("is written in the account's language", async () => {
    const mail = new EmailChangedNoticeMail(
      userOf('new@example.test', 'fr'),
      'old@example.test',
      'https://app.example.test/forgot-password'
    )

    await mail.build()

    mail.message.assertSubject(`L'adresse e-mail de votre compte ${brand.name} a changé`)
  })
})
