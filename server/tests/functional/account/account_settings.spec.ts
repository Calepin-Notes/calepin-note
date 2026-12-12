import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import type { AuthUser } from '@calepin/shared'
import User from '#models/user'
import UserToken from '#models/user_token'
import EmailChangeMail from '#mails/email_change_mail'
import EmailChangedNoticeMail from '#mails/email_changed_notice_mail'
import { fakeMailer, setupHttpGroup } from '#tests/utils/http'
import { lastEmailChangeToken } from '#tests/utils/account'
import { seedSignedInSession, sessionExists } from '#tests/utils/sessions'
import { DEFAULT_TEST_PASSWORD, UserFactory } from '#database/factories/user_factory'

const newPassword = 'a-brand-new-password'

test.group('Account: language', (group) => {
  setupHttpGroup(group)

  test('records the language of the account', async ({ client, assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    const response = await client.patch('/api/account').json({ locale: 'fr' }).loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.locale, 'fr')
    const storedUser = await User.findOrFail(user.id)
    assert.equal(storedUser.locale, 'fr')
  })

  test('rejects an unknown language and keeps the previous one', async ({ client, assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    const response = await client
      .patch('/api/account')
      .json({ locale: 'de' } as object)
      .loginAs(user)

    response.assertStatus(422)
    const storedUser = await User.findOrFail(user.id)
    assert.equal(storedUser.locale, 'en')
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ locale: 'fr' })

    response.assertStatus(401)
  })

  test("changes only the signed-in user's language", async ({ client, assert }) => {
    const other = await UserFactory.merge({ locale: 'en' }).create()
    const user = await UserFactory.merge({ locale: 'en' }).create()

    await client.patch('/api/account').json({ locale: 'fr' }).loginAs(user)

    const storedOther = await User.findOrFail(other.id)
    assert.equal(storedOther.locale, 'en')
  })
})

test.group('Account: password', (group) => {
  setupHttpGroup(group)

  test('changes the password with the current one', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, password: newPassword })
      .loginAs(user)

    response.assertStatus(200)
    const stored = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(stored.password, newPassword))
  })

  test('signs out the other sessions and keeps the current one', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const current = await seedSignedInSession(user)
    const other = await seedSignedInSession(user)
    const request = client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, password: newPassword })
    request.sessionClient.sessionId = current

    const response = await request

    response.assertStatus(200)
    assert.equal(response.session('auth_web'), user.id)
    assert.isFalse(await sessionExists(other))
  })

  test("leaves another account's sessions open", async ({ client, assert }) => {
    const user = await UserFactory.create()
    const stranger = await UserFactory.create()
    const strangerSession = await seedSignedInSession(stranger)

    await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, password: newPassword })
      .loginAs(user)

    assert.isTrue(await sessionExists(strangerSession))
  })

  test('signs out no session when the password is wrong', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await seedSignedInSession(user)

    await client
      .patch('/api/account')
      .json({ currentPassword: 'not-my-password', password: newPassword })
      .loginAs(user)

    assert.isTrue(await sessionExists(other))
  })

  test('refuses a wrong current password and keeps the password', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: 'not-my-password', password: newPassword })
      .loginAs(user)

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_WRONG_PASSWORD' })
    const storedUser = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(storedUser.password, DEFAULT_TEST_PASSWORD))
  })

  test('requires the current password and writes nothing', async ({ client, assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    const response = await client
      .patch('/api/account')
      .json({ password: newPassword, locale: 'fr' })
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(stored.password, DEFAULT_TEST_PASSWORD))
    assert.equal(stored.locale, 'en')
  })

  test('applies the sign-up rules to the new password', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, password: 'short' })
      .loginAs(user)

    response.assertStatus(422)
    const storedUser = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(storedUser.password, DEFAULT_TEST_PASSWORD))
  })

  test('requires a session', async ({ client }) => {
    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, password: newPassword })

    response.assertStatus(401)
  })
})

test.group('Account: e-mail address', (group) => {
  setupHttpGroup(group)

  test('sends a confirmation link to the new address only', async ({ client, assert }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'new@example.test' })
      .loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.email, 'old@example.test')
    fakeMailer().mails.assertSent(EmailChangeMail, (mail) => {
      mail.message.assertTo('new@example.test')
      return true
    })
  })

  test('switches the address when the link is opened, then notifies the old one', async ({
    client,
  }) => {
    const user = await UserFactory.merge({ email: 'old@example.test' }).create()
    await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'new@example.test' })
      .loginAs(user)

    const response = await client
      .post('/api/account/email/confirm')
      .json({ token: lastEmailChangeToken() })

    response.assertStatus(204)
    const login = await client
      .post('/api/auth/login')
      .json({ email: 'new@example.test', password: DEFAULT_TEST_PASSWORD })
    login.assertStatus(200)
    fakeMailer().mails.assertSent(
      EmailChangedNoticeMail,
      (mail) => mail.previousEmail === 'old@example.test'
    )
  })

  test('refuses an unknown link', async ({ client }) => {
    const response = await client.post('/api/account/email/confirm').json({ token: 'x'.repeat(43) })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_TOKEN' })
  })

  test('rejects a malformed link token', async ({ client }) => {
    const response = await client.post('/api/account/email/confirm').json({ token: 'short' })

    response.assertStatus(422)
  })

  test('refuses an address used by another account', async ({ client, assert }) => {
    await UserFactory.merge({ email: 'taken@example.test' }).create()
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'taken@example.test' })
      .loginAs(user)

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_EMAIL_TAKEN' })
    assert.lengthOf(await UserToken.all(), 0)
    fakeMailer().mails.assertNoneSent()
  })

  test('refuses a wrong current password and sends nothing', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: 'not-my-password', email: 'new@example.test' })
      .loginAs(user)

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_WRONG_PASSWORD' })
    fakeMailer().mails.assertNoneSent()
  })

  test('rejects an invalid address and sends nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'not-an-address' })
      .loginAs(user)

    response.assertStatus(422)
    assert.lengthOf(await UserToken.all(), 0)
    fakeMailer().mails.assertNoneSent()
  })

  test('requires the current password', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ email: 'new@example.test' })
      .loginAs(user)

    response.assertStatus(422)
    fakeMailer().mails.assertNoneSent()
  })

  test('requires a session to ask for a change', async ({ client }) => {
    const response = await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'new@example.test' })

    response.assertStatus(401)
  })

  test('a link only moves its own account, whoever is signed in', async ({ client, assert }) => {
    const owner = await UserFactory.merge({ email: 'owner@example.test' }).create()
    const stranger = await UserFactory.merge({ email: 'stranger@example.test' }).create()
    await client
      .patch('/api/account')
      .json({ currentPassword: DEFAULT_TEST_PASSWORD, email: 'moved@example.test' })
      .loginAs(owner)

    const response = await client
      .post('/api/account/email/confirm')
      .json({ token: lastEmailChangeToken() })
      .loginAs(stranger)

    response.assertStatus(204)
    const storedOwner = await User.findOrFail(owner.id)
    assert.equal(storedOwner.email, 'moved@example.test')
    const storedStranger = await User.findOrFail(stranger.id)
    assert.equal(storedStranger.email, 'stranger@example.test')
  })
})
