import { test } from '@japa/runner'
import AuthLinkMail from '#mails/auth_link_mail'
import { fakeMailer, setupHttpGroup } from '#tests/utils/http'
import { lastMailedToken } from '#tests/utils/mails'
import { UserFactory } from '#database/factories/user_factory'

test.group('Password reset', (group) => {
  setupHttpGroup(group)

  test('sends a reset link to an existing account', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.post('/api/auth/forgot-password').json({ email: user.email })

    response.assertStatus(204)
    fakeMailer().mails.assertSent(AuthLinkMail, (message) => message.kind === 'reset')
  })

  test('answers identically for an unknown address and sends nothing', async ({ client }) => {
    const response = await client
      .post('/api/auth/forgot-password')
      .json({ email: 'ghost@example.test' })

    response.assertStatus(204)
    fakeMailer().mails.assertNoneSent()
  })

  test('resets the password with the mailed token, once', async ({ client }) => {
    const user = await UserFactory.create()
    await client.post('/api/auth/forgot-password').json({ email: user.email })
    const token = lastMailedToken('reset')

    const response1 = await client
      .post('/api/auth/reset-password')
      .json({ token, password: 'brand-new-password' })

    response1.assertStatus(204)

    const response2 = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: 'brand-new-password' })

    response2.assertStatus(200)
    const response3 = await client
      .post('/api/auth/reset-password')
      .json({ token, password: 'another-password' })

    response3.assertStatus(400)
  })

  test('rejects a too short new password', async ({ client }) => {
    const user = await UserFactory.create()
    await client.post('/api/auth/forgot-password').json({ email: user.email })

    const response = await client
      .post('/api/auth/reset-password')
      .json({ token: lastMailedToken('reset'), password: 'short' })

    response.assertStatus(422)
  })
})
