import { test } from '@japa/runner'
import { defaultTimeZone, type AuthUser } from '@calepin/shared'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'

test.group('Account: time zone', (group) => {
  setupHttpGroup(group)

  test('new accounts start in UTC', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/auth/me').loginAs(user)

    assert.equal((response.body() as { data: AuthUser }).data.timeZone, defaultTimeZone)
  })

  test('records the time zone of the user', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ timeZone: 'Europe/Paris' })
      .loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.timeZone, 'Europe/Paris')
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.timeZone, 'Europe/Paris')
  })

  test('rejects an unknown time zone and keeps the previous one', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ timeZone: 'Mars/Olympus' })
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.timeZone, defaultTimeZone)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ timeZone: 'Europe/Paris' })

    response.assertStatus(401)
  })
})
