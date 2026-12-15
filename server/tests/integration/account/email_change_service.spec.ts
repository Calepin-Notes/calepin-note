import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import UserToken from '#models/user_token'
import EmailChangeService from '#services/email_change_service'
import UserTokenService from '#services/user_token_service'
import EmailChangedNoticeMail from '#mails/email_changed_notice_mail'
import { UserFactory } from '#database/factories/user_factory'
import { EmailTakenError, InvalidTokenError } from '#exceptions/auth_errors'

let fakeMail: ReturnType<typeof mail.fake>

function makeService(): { service: EmailChangeService; tokens: UserTokenService } {
  const tokens = new UserTokenService()
  return { service: new EmailChangeService(tokens), tokens }
}

test.group('EmailChangeService.confirm', (group) => {
  group.each.setup(async () => {
    await limiter.clear()
    fakeMail = mail.fake()
    const restoreDb = await testUtils.db().withGlobalTransaction()
    return async () => {
      mail.restore()
      await restoreDb()
    }
  })

  test('switches the account to the new address, verified', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).apply('unverified').create()
    const { service, tokens } = makeService()
    const token = await tokens.issueEmailChange(user, 'new@example.test')

    await service.confirm(token)

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.email, 'new@example.test')
    assert.isNotNull(stored.emailVerifiedAt)
  })

  test('sends a notice to the previous address', async () => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()
    const { service, tokens } = makeService()

    await service.confirm(await tokens.issueEmailChange(user, 'new@example.test'))

    fakeMail.mails.assertSent(
      EmailChangedNoticeMail,
      (message) => message.previousEmail === 'old@example.test'
    )
  })

  test('works once', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, tokens } = makeService()
    const token = await tokens.issueEmailChange(user, 'new@example.test')
    await service.confirm(token)

    const error = await service.confirm(token).catch((caught: unknown) => caught)

    assert.instanceOf(error, InvalidTokenError)
  })

  test('refuses an expired link and keeps the address', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()
    const { service, tokens } = makeService()
    const token = await tokens.issueEmailChange(user, 'new@example.test')
    await UserToken.query()
      .where('user_id', user.id)
      .update({ expires_at: DateTime.now().minus({ minutes: 1 }).toSQL() })

    const error = await service.confirm(token).catch((caught: unknown) => caught)

    assert.instanceOf(error, InvalidTokenError)
    const storedUser = await User.findOrFail(user.id)
    assert.equal(storedUser.email, 'old@example.test')
  })

  test('refuses an address taken meanwhile by another account', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()
    const { service, tokens } = makeService()
    const token = await tokens.issueEmailChange(user, 'new@example.test')
    await UserFactory.merge({ email: 'new@example.test' }).create()

    const error = await service.confirm(token).catch((caught: unknown) => caught)

    assert.instanceOf(error, EmailTakenError)
    const storedUser = await User.findOrFail(user.id)
    assert.equal(storedUser.email, 'old@example.test')
    fakeMail.mails.assertNoneSent()
  })

  test('revokes the links sent to the previous address', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, tokens } = makeService()
    const reset = await tokens.issue(user, 'password_reset')

    await service.confirm(await tokens.issueEmailChange(user, 'new@example.test'))

    assert.isNull(await tokens.consume(reset, 'password_reset'))
  })
})
