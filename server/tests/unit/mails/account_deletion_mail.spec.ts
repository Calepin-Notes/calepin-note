import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { brand } from '@calepin/shared/brand'
import User from '#models/user'
import AccountDeletionMail from '#mails/account_deletion_mail'

const purgeAt = DateTime.fromISO('2027-01-11T10:00:00.000Z')
const signIn = 'https://app.example.test/login'

/** A user that is never saved: the mail only reads its fields. */
function userOf(locale: string): User {
  return new User().merge({
    email: 'alice@example.test',
    locale: locale as User['locale'],
    timeZone: 'Europe/Paris',
  })
}

async function built(locale: string): Promise<AccountDeletionMail> {
  const mail = new AccountDeletionMail(userOf(locale), purgeAt, signIn)
  await mail.build()
  return mail
}

test.group('AccountDeletionMail', () => {
  test('goes to the account with the purge date and the sign-in link', async () => {
    const mail = await built('en')

    mail.message.assertTo('alice@example.test')
    mail.message.assertSubject(`Your ${brand.name} account will be deleted`)
    mail.message.assertTextIncludes('January 11, 2027')
    mail.message.assertTextIncludes('Cancel deletion')
    mail.message.assertHtmlIncludes(signIn)
  })

  test("is written in the account's language", async () => {
    const mail = await built('fr')

    mail.message.assertSubject(`Votre compte ${brand.name} va être supprimé`)
    mail.message.assertTextIncludes('11 janvier 2027')
    mail.message.assertTextIncludes('Annuler la suppression')
    mail.message.assertHtmlIncludes('lang="fr"')
  })

  test('falls back to the default language for an unknown locale', async () => {
    const mail = await built('xx')

    mail.message.assertSubject(`Your ${brand.name} account will be deleted`)
    mail.message.assertHtmlIncludes('lang="en"')
  })
})
