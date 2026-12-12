import { test } from '@japa/runner'
import User from '#models/user'
import AuthLinkMail from '#mails/auth_link_mail'
import { fakeMailer, setupHttpGroup } from '#tests/utils/http'
import { lastMailedToken } from '#tests/utils/mails'
import { authLimitPerMinute } from '#start/limiter'

async function registerAndGetToken(client: import('@japa/api-client').ApiClient) {
  await client
    .post('/api/auth/register')
    .json({ email: 'v@example.test', password: 'a-long-password' })
  return lastMailedToken('verify')
}

test.group('E-mail verification', (group) => {
  setupHttpGroup(group)

  test('limits the confirmations an IP address may send per minute', async ({ client }) => {
    await Promise.all(
      Array.from({ length: authLimitPerMinute }, () =>
        client.post('/api/auth/verify-email').json({ token: 'unknown' })
      )
    )

    const response = await client.post('/api/auth/verify-email').json({ token: 'unknown' })

    response.assertStatus(429)
    response.assertBodyContains({ code: 'E_TOO_MANY_REQUESTS' })
  })

  test('verifies the address with the mailed token', async ({ client, assert }) => {
    const token = await registerAndGetToken(client)

    const response = await client.post('/api/auth/verify-email').json({ token })

    response.assertStatus(200)
    response.assertBodyContains({ data: { emailVerified: true } })
    const user = await User.findByOrFail('email', 'v@example.test')
    assert.isNotNull(user.emailVerifiedAt)
  })

  test('a token works only once', async ({ client }) => {
    const token = await registerAndGetToken(client)
    await client.post('/api/auth/verify-email').json({ token })

    const response = await client.post('/api/auth/verify-email').json({ token })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_TOKEN' })
  })

  test('rejects an unknown token', async ({ client }) => {
    const response = await client.post('/api/auth/verify-email').json({ token: 'x'.repeat(43) })

    response.assertStatus(400)
  })

  test('resending invalidates the previous link', async ({ client }) => {
    await client
      .post('/api/auth/register')
      .json({ email: 'r@example.test', password: 'a-long-password' })
    const first = lastMailedToken('verify')
    const user = await User.findByOrFail('email', 'r@example.test')

    const resend = await client.post('/api/auth/verify-email/resend').loginAs(user)
    resend.assertStatus(204)
    fakeMailer().mails.assertSentCount(AuthLinkMail, 2)

    const response1 = await client.post('/api/auth/verify-email').json({ token: first })

    response1.assertStatus(400)
    const response2 = await client
      .post('/api/auth/verify-email')
      .json({ token: lastMailedToken('verify') })

    response2.assertStatus(200)
  })
})
