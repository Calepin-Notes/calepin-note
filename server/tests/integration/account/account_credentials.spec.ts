import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { errors as limiterErrors } from '@adonisjs/limiter'
import User from '#models/user'
import UserToken from '#models/user_token'
import EmailChangeMail from '#mails/email_change_mail'
import { currentPasswordAttempts } from '#services/account_service'
import { emailsLimitPer15Minutes } from '#start/limiter'
import { makeAccountService } from '#tests/utils/account'
import { DEFAULT_TEST_PASSWORD, UserFactory } from '#database/factories/user_factory'
import { EmailTakenError, EmailUnchangedError, WrongPasswordError } from '#exceptions/auth_errors'

let fakeMail: ReturnType<typeof mail.fake>

test.group('AccountService.update: language, password and e-mail', (group) => {
  group.each.setup(async () => {
    await limiter.clear()
    fakeMail = mail.fake()
    const restoreDb = await testUtils.db().withGlobalTransaction()
    return async () => {
      mail.restore()
      await restoreDb()
    }
  })

  test('records the language', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    await makeAccountService().service.update(user, { locale: 'fr' })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.locale, 'fr')
  })

  test('changes the password and signs out the other sessions', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, sessions } = makeAccountService()

    await service.update(user, {
      currentPassword: DEFAULT_TEST_PASSWORD,
      password: 'a-brand-new-password',
    })

    const stored = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(stored.password, 'a-brand-new-password'))
    assert.deepEqual(sessions.signedOutOthers, [user.id])
  })

  test('refuses a wrong current password and writes nothing', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()
    const { service, sessions } = makeAccountService()

    const error = await service
      .update(user, { currentPassword: 'wrong', password: 'a-brand-new-password', locale: 'fr' })
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, WrongPasswordError)
    const stored = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(stored.password, DEFAULT_TEST_PASSWORD))
    assert.equal(stored.locale, 'en')
    assert.deepEqual(sessions.signedOutOthers, [])
  })

  test('blocks the account after too many wrong current passwords', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = makeAccountService()
    const wrong = { currentPassword: 'wrong', password: 'a-brand-new-password' }
    for (let attempt = 0; attempt < currentPasswordAttempts.requests; attempt++) {
      await service.update(user, wrong).catch(() => null)
    }

    const error = await service
      .update(user, { currentPassword: DEFAULT_TEST_PASSWORD, password: 'a-brand-new-password' })
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, limiterErrors.E_TOO_MANY_REQUESTS)
  })

  test('sends a link to the new address and keeps the current one', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()

    await makeAccountService().service.update(user, {
      currentPassword: DEFAULT_TEST_PASSWORD,
      email: '  New@Example.test ',
    })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.email, 'old@example.test')
    const token = await UserToken.query().where('user_id', user.id).firstOrFail()
    assert.equal(token.type, 'email_change')
    assert.equal(token.newEmail, 'new@example.test')
    fakeMail.mails.assertSent(EmailChangeMail, (message) => message.newEmail === 'new@example.test')
  })

  test('a new request revokes the link of the previous one', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = makeAccountService()
    const current = { currentPassword: DEFAULT_TEST_PASSWORD }

    await service.update(user, { ...current, email: 'first@example.test' })
    await service.update(user, { ...current, email: 'second@example.test' })

    const tokens = await UserToken.query().where('user_id', user.id)
    assert.deepEqual(
      tokens.map((token) => token.newEmail),
      ['second@example.test']
    )
  })

  test('refuses an address used by another account, sending nothing', async ({ assert }) => {
    await UserFactory.merge({ email: 'taken@example.test' }).create()
    const user = await UserFactory.create()

    const error = await makeAccountService()
      .service.update(user, { currentPassword: DEFAULT_TEST_PASSWORD, email: 'TAKEN@example.test' })
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, EmailTakenError)
    assert.lengthOf(await UserToken.query().where('user_id', user.id), 0)
    fakeMail.mails.assertNoneSent()
  })

  test("refuses the account's own address", async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'me@example.test' }).create()

    const error = await makeAccountService()
      .service.update(user, { currentPassword: DEFAULT_TEST_PASSWORD, email: 'ME@example.test' })
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, EmailUnchangedError)
    fakeMail.mails.assertNoneSent()
  })

  test('limits the e-mail change links an account may ask for', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = makeAccountService()
    for (let index = 0; index < emailsLimitPer15Minutes; index++) {
      await service.update(user, {
        currentPassword: DEFAULT_TEST_PASSWORD,
        email: `try-${index}@example.test`,
      })
    }

    const error = await service
      .update(user, { currentPassword: DEFAULT_TEST_PASSWORD, email: 'one-more@example.test' })
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, limiterErrors.E_TOO_MANY_REQUESTS)
  })
})
