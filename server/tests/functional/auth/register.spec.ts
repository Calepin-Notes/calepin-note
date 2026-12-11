import { test } from '@japa/runner'
import env from '#start/env'
import { registrationLimitPerHour } from '#start/limiter'
import User from '#models/user'
import AuthLinkMail from '#mails/auth_link_mail'
import { fakeMailer, setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'

const validPayload = {
  email: 'New.User@Example.test',
  password: 'a-long-password',
  locale: 'fr' as const,
}

test.group('POST /api/auth/register', (group) => {
  setupHttpGroup(group)

  test('creates an unverified account, signs in and sends the verification e-mail', async ({
    client,
    assert,
  }) => {
    const response = await client.post('/api/auth/register').json(validPayload)

    response.assertStatus(201)
    response.assertBodyContains({
      data: { email: 'new.user@example.test', emailVerified: false, locale: 'fr', plan: 'free' },
    })
    const user = await User.findByOrFail('email', 'new.user@example.test')
    assert.notEqual(user.password, validPayload.password)
    fakeMailer().mails.assertSent(AuthLinkMail, (message) => message.kind === 'verify')

    assert.equal(response.session('auth_web'), user.id)
  })

  test('creates an account that has not completed the first-launch assistant', async ({
    client,
    assert,
  }) => {
    const response = await client.post('/api/auth/register').json(validPayload)

    response.assertStatus(201)
    response.assertBodyContains({ data: { onboardingCompleted: false } })
    const user = await User.findByOrFail('email', 'new.user@example.test')
    assert.isNull(user.onboardingCompletedAt)
  })

  test('uses the request language when no locale is given', async ({ client }) => {
    const response = await client
      .post('/api/auth/register')
      .header('Accept-Language', 'fr-FR,fr;q=0.9')
      .json({ email: 'lang@example.test', password: 'a-long-password' })

    response.assertBodyContains({ data: { locale: 'fr' } })
  })

  test('rejects invalid input without creating anything', async ({ client, assert }) => {
    const response = await client
      .post('/api/auth/register')
      .json({ email: 'nope', password: 'short' })

    response.assertStatus(422)
    assert.lengthOf(await User.all(), 0)
    fakeMailer().mails.assertNoneSent()
  })

  test('refuses an e-mail already registered, whatever its case', async ({ client }) => {
    await UserFactory.merge({ email: 'taken@example.test' }).create()

    const response = await client
      .post('/api/auth/register')
      .json({ ...validPayload, email: 'TAKEN@example.test' })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_EMAIL_TAKEN' })
  })

  test('is refused when registration is closed', async ({ client, assert, cleanup }) => {
    env.set('REGISTRATION_OPEN', false)
    cleanup(() => env.set('REGISTRATION_OPEN', true))

    const response = await client.post('/api/auth/register').json(validPayload)

    response.assertStatus(403)
    response.assertBodyContains({ code: 'E_REGISTRATION_CLOSED' })
    assert.lengthOf(await User.all(), 0)
  })

  test('is rate limited per IP address', async ({ client }) => {
    const attempts = Array.from({ length: registrationLimitPerHour }, (_, index) =>
      client.post('/api/auth/register').json({ ...validPayload, email: `u${index}@example.test` })
    )
    await Promise.all(attempts)

    const response = await client
      .post('/api/auth/register')
      .json({ ...validPayload, email: 'late@example.test' })

    response.assertStatus(429)
    response.assertBodyContains({ code: 'E_TOO_MANY_REQUESTS' })
  })

  test('is refused to a signed-in user', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.post('/api/auth/register').json(validPayload).loginAs(user)

    response.assertStatus(409)
  })
})
