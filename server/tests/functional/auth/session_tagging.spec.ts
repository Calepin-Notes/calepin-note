import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import UserSessions from '#services/user_sessions'
import { FakeUserSessions } from '#tests/utils/account'
import { setupHttpGroup } from '#tests/utils/http'
import { DEFAULT_TEST_PASSWORD, UserFactory } from '#database/factories/user_factory'

/**
 * Every sign-in tags its session with the user id, so that a password
 * change can close the other sessions of the account.
 */
test.group('Session tagging on sign-in', (group) => {
  setupHttpGroup(group)
  let sessions: FakeUserSessions
  group.each.setup(() => {
    sessions = new FakeUserSessions()
    app.container.swap(UserSessions, () => sessions as unknown as UserSessions)
    return () => app.container.restore(UserSessions)
  })

  test('a sign-in with the password tags its session', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    response.assertStatus(200)
    assert.deepEqual(sessions.tagged, [user.id])
  })

  test('a sign-up tags its session', async ({ client, assert }) => {
    const response = await client
      .post('/api/auth/register')
      .json({ email: 'tagged@example.test', password: 'a-long-password' })

    response.assertStatus(201)
    assert.lengthOf(sessions.tagged, 1)
  })

  test('a wrong password tags nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    await client.post('/api/auth/login').json({ email: user.email, password: 'wrong-password' })

    assert.deepEqual(sessions.tagged, [])
  })

  test('a sign-out untags its session', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.post('/api/auth/logout').loginAs(user)

    response.assertStatus(204)
    assert.deepEqual(sessions.untagged, [user.id])
  })
})
