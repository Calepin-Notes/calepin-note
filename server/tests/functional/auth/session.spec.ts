import { test } from '@japa/runner'
import { setupHttpGroup } from '#tests/utils/http'
import { DEFAULT_TEST_PASSWORD, UserFactory } from '#database/factories/user_factory'

test.group('Session: login, me, logout', (group) => {
  setupHttpGroup(group)

  test('logs in with valid credentials, case-insensitive e-mail', async ({ client }) => {
    await UserFactory.merge({ email: 'alice@example.test' }).create()

    const response = await client
      .post('/api/auth/login')
      .json({ email: 'ALICE@example.test', password: DEFAULT_TEST_PASSWORD })

    response.assertStatus(200)
    response.assertBodyContains({ data: { email: 'alice@example.test' } })
    response.assertCookie('calepin-notes-session')
  })

  test('rejects a wrong password with a generic error', async ({ client }) => {
    await UserFactory.merge({ email: 'alice@example.test' }).create()

    const response = await client
      .post('/api/auth/login')
      .json({ email: 'alice@example.test', password: 'wrong-password' })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
  })

  test('answers the same way for an unknown e-mail', async ({ client }) => {
    const response = await client
      .post('/api/auth/login')
      .json({ email: 'ghost@example.test', password: 'whatever-pass' })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
  })

  test('opens no session for an account pending deletion', async ({ client }) => {
    const user = await UserFactory.apply('deleted').create()

    const response = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    response.assertStatus(403)
    response.assertBodyContains({ code: 'E_ACCOUNT_PENDING_DELETION' })
  })

  test('blocks an account after 5 failed attempts', async ({ client }) => {
    const user = await UserFactory.create()
    // Failures must be sequential: the limiter counts them one by one.
    for (let attempt = 0; attempt < 5; attempt++) {
      await client.post('/api/auth/login').json({ email: user.email, password: 'wrong-password' })
    }

    const response = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    response.assertStatus(429)
  })

  test('returns the current user', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/auth/me').loginAs(user)

    response.assertStatus(200)
    response.assertBodyContains({ data: { id: user.id, email: user.email, emailVerified: true } })
  })

  test('requires a session for /me and /logout', async ({ client }) => {
    const response1 = await client.get('/api/auth/me')

    response1.assertStatus(401)
    const response2 = await client.post('/api/auth/logout')

    response2.assertStatus(401)
  })

  test('logs out', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.post('/api/auth/logout').loginAs(user)

    response.assertStatus(204)
  })
})
