import { test } from '@japa/runner'
import { type DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import { SessionCollection } from '@adonisjs/session'
import { accountDeletionErrorCodes, accountRestoreMinutes, mcpPath } from '@calepin/shared'
import User from '#models/user'
import AccountDeletionMail from '#mails/account_deletion_mail'
import AuthLinkMail from '#mails/auth_link_mail'
import UserTokenService from '#services/user_token_service'
import { fakeMailer, setupHttpGroup } from '#tests/utils/http'
import { pullAs } from '#tests/utils/sync'
import { createAgentToken } from '#tests/utils/agents'
import { FakeSessionCollection, taggedSessionsDuring } from '#tests/utils/account_deletion'
import { TEST_EPOCH, totpCodeAt, useFakeClock, wrongTotpCodeAt } from '#tests/utils/two_factor'
import {
  DEFAULT_TEST_PASSWORD,
  DEFAULT_TEST_RECOVERY_CODES,
  UserFactory,
} from '#database/factories/user_factory'

const password = DEFAULT_TEST_PASSWORD
const pendingCode = accountDeletionErrorCodes.pendingDeletion

/** A response body read without the route's typed (success) answer. */
function errorBody(response: { body(): unknown }): Record<string, unknown> {
  return response.body() as Record<string, unknown>
}

async function storedDeletedAt(userId: string): Promise<DateTime | null> {
  const stored = await User.findOrFail(userId)
  return stored.deletedAt
}

test.group('DELETE /api/account', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('deletes the account, answers the purge date and signs out', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })

    const response = await client
      .delete('/api/account')
      .withSession(login.session())
      .json({ password })

    response.assertStatus(200)
    const deletedAt = await storedDeletedAt(user.id)
    assert.isNotNull(deletedAt)
    assert.equal(errorBody(response).purgeAt, deletedAt!.plus({ days: 30 }).toUTC().toISO())
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(401)
  })

  test('sends the confirmation e-mail', async ({ client, assert }) => {
    const user = await UserFactory.create()

    await client.delete('/api/account').loginAs(user).json({ password })

    const sent = fakeMailer().mails.sent((message) => message instanceof AccountDeletionMail)
    assert.lengthOf(sent, 1)
  })

  test('closes every session tagged with the account, not those of others', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const sessions = new FakeSessionCollection()
    await sessions.tag('alice-phone', alice!.id)
    await sessions.tag('alice-laptop', alice!.id)
    await sessions.tag('bob-phone', bob!.id)
    app.container.swap(SessionCollection, () => sessions)

    try {
      await client.delete('/api/account').loginAs(alice!).json({ password })
    } finally {
      app.container.restore(SessionCollection)
    }

    assert.sameMembers(sessions.destroyed, ['alice-phone', 'alice-laptop'])
    assert.lengthOf(await sessions.tagged(bob!.id), 1)
  })

  test('a sign-in tags its session with the account', async ({ client, assert }) => {
    const user = await UserFactory.create()
    let sessionId: string | undefined

    const seen = await taggedSessionsDuring(user.id, async () => {
      const login = await client.post('/api/auth/login').json({ email: user.email, password })
      sessionId = login.cookie('calepin-notes-session')?.value
    })

    assert.deepEqual(seen, [[sessionId!]])
  })

  test('a session of the account left open authenticates no one', async ({ client }) => {
    const user = await UserFactory.create()
    await client.delete('/api/account').loginAs(user).json({ password })

    const me = await client.get('/api/auth/me').loginAs(user)
    const pull = await pullAs(client, user)

    me.assertStatus(401)
    pull.assertStatus(401)
  })

  test('revokes the MCP tokens at once', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    await client.delete('/api/account').loginAs(user).json({ password })

    const response = await client
      .post(mcpPath)
      .header('Authorization', `Bearer ${secret}`)
      .header('Accept', 'application/json, text/event-stream')
      .json({ jsonrpc: '2.0', id: 1, method: 'ping' })

    response.assertStatus(401)
    assert.lengthOf(await User.accessTokens.all(user), 0)
  })

  test("leaves another user's account alone", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)

    await client.delete('/api/account').loginAs(alice!).json({ password })

    assert.isNull(await storedDeletedAt(bob!.id))
    const me = await client.get('/api/auth/me').loginAs(bob!)
    me.assertStatus(200)
  })

  test('needs a session', async ({ client }) => {
    const response = await client.delete('/api/account').json({ password })

    response.assertStatus(401)
  })

  test('refuses a missing password and deletes nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .delete('/api/account')
      .loginAs(user)
      .json({} as never)

    response.assertStatus(422)
    assert.isNull(await storedDeletedAt(user.id))
  })

  test('refuses a wrong password and deletes nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .delete('/api/account')
      .loginAs(user)
      .json({ password: 'wrong-password' })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
    assert.isNull(await storedDeletedAt(user.id))
    assert.lengthOf(fakeMailer().mails.sent(), 0)
  })

  test('with two-factor on, refuses a missing code', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client.delete('/api/account').loginAs(user).json({ password })

    response.assertStatus(401)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.isNull(await storedDeletedAt(user.id))
  })

  test('with two-factor on, refuses a wrong code', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const code = await wrongTotpCodeAt(TEST_EPOCH)

    const response = await client.delete('/api/account').loginAs(user).json({ password, code })

    response.assertStatus(401)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.isNull(await storedDeletedAt(user.id))
  })

  test('with two-factor on, deletes with the right code', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const code = await totpCodeAt(TEST_EPOCH)

    const response = await client.delete('/api/account').loginAs(user).json({ password, code })

    response.assertStatus(200)
    assert.isNotNull(await storedDeletedAt(user.id))
  })

  test('refuses a TOTP code and a recovery code together', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const code = await totpCodeAt(TEST_EPOCH)

    const response = await client
      .delete('/api/account')
      .loginAs(user)
      .json({ password, code, recoveryCode: DEFAULT_TEST_RECOVERY_CODES[0] })

    response.assertStatus(422)
    assert.isNull(await storedDeletedAt(user.id))
  })
})

test.group('Sign-in of an account pending deletion', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('the right password opens no session and answers the purge date', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('deleted').create()

    const login = await client.post('/api/auth/login').json({ email: user.email, password })

    login.assertStatus(403)
    login.assertBodyContains({ code: pendingCode })
    assert.equal(errorBody(login).purgeAt, user.deletedAt!.plus({ days: 30 }).toUTC().toISO())
    const me = await client.get('/api/auth/me').withSession(login.session())
    me.assertStatus(401)
  })

  test('a wrong password gets the usual generic failure', async ({ client, assert }) => {
    const user = await UserFactory.apply('deleted').create()

    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: 'wrong-password' })

    login.assertStatus(400)
    assert.sameMembers(Object.keys(errorBody(login)), ['code', 'message'])
    assert.equal(errorBody(login).code, 'E_INVALID_CREDENTIALS')
  })

  test('with two-factor on, the pending state shows only after the code', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').apply('deleted').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    login.assertStatus(202)

    const code = await totpCodeAt(TEST_EPOCH)
    const second = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ code })

    second.assertStatus(403)
    second.assertBodyContains({ code: pendingCode })
  })

  test('sign-up with the address of a pending account is refused as taken', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('deleted').create()

    const response = await client
      .post('/api/auth/register')
      .json({ email: user.email, password: 'another-long-password' })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_EMAIL_TAKEN' })
    assert.lengthOf(await User.query().where('email', user.email), 1)
  })

  test('a password reset is never sent', async ({ client, assert }) => {
    const user = await UserFactory.apply('deleted').create()

    const response = await client.post('/api/auth/forgot-password').json({ email: user.email })

    response.assertStatus(204)
    assert.lengthOf(
      fakeMailer().mails.sent((message) => message instanceof AuthLinkMail),
      0
    )
  })

  test('a reset link sent before the deletion stops working', async ({ client }) => {
    const user = await UserFactory.create()
    const tokens = await app.container.make(UserTokenService)
    const token = await tokens.issue(user, 'password_reset')
    await client.delete('/api/account').loginAs(user).json({ password })

    const response = await client
      .post('/api/auth/reset-password')
      .json({ token, password: 'a-brand-new-password' })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_TOKEN' })
  })
})

test.group('POST /api/account/restore', (group) => {
  setupHttpGroup(group)
  const clock = useFakeClock(group)

  test('cancels the deletion after the sign-in and signs in', async ({ client, assert }) => {
    const user = await UserFactory.apply('deleted').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })

    const response = await client.post('/api/account/restore').withSession(login.session())

    response.assertStatus(200)
    response.assertBodyContains({ data: { id: user.id } })
    assert.isNull(await storedDeletedAt(user.id))
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(200)
  })

  test('cancels the deletion after the two-factor step too', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').apply('deleted').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    const code = await totpCodeAt(TEST_EPOCH)
    const second = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ code })

    const response = await client.post('/api/account/restore').withSession(second.session())

    response.assertStatus(200)
    assert.isNull(await storedDeletedAt(user.id))
  })

  test('refuses without a sign-in of a pending account', async ({ client }) => {
    const response = await client.post('/api/account/restore')

    response.assertStatus(401)
    response.assertBodyContains({ code: accountDeletionErrorCodes.restoreExpired })
  })

  test('refuses after a sign-in whose password was not accepted', async ({ client, assert }) => {
    const user = await UserFactory.apply('deleted').create()
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: 'wrong-password' })

    const response = await client.post('/api/account/restore').withSession(login.session())

    response.assertStatus(401)
    assert.isNotNull(await storedDeletedAt(user.id))
  })

  test('refuses once the restore window is over', async ({ client, assert }) => {
    const user = await UserFactory.apply('deleted').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    clock.advance(accountRestoreMinutes * 60 + 1)

    const response = await client.post('/api/account/restore').withSession(login.session())

    response.assertStatus(401)
    response.assertBodyContains({ code: accountDeletionErrorCodes.restoreExpired })
    assert.isNotNull(await storedDeletedAt(user.id))
  })

  test('refuses when the account was purged meanwhile', async ({ client }) => {
    const user = await UserFactory.apply('deleted').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    await user.delete()

    const response = await client.post('/api/account/restore').withSession(login.session())

    response.assertStatus(401)
    response.assertBodyContains({ code: accountDeletionErrorCodes.restoreExpired })
  })
})
