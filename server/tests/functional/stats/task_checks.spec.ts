import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { expectedUserHeader } from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter, exhaustLimiterForTestClient } from '#tests/utils/sync'
import { writeHistory } from '#tests/utils/stats'
import { UserFactory } from '#database/factories/user_factory'

const minutesAgo = (minutes: number) => DateTime.now().minus({ minutes }).startOf('second')

test.group('Stats: task checks', (group) => {
  setupHttpGroup(group)

  test('answers the tasks checked by the revisions of the user', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [, second, third] = await writeHistory(user, [
      { at: minutesAgo(30), body: '- [ ] one\n- [ ] two\n- [ ] three' },
      { at: minutesAgo(20), body: '- [x] one\n- [ ] two\n- [ ] three' },
      { at: minutesAgo(10), body: '- [x] one\n- [x] two\n- [x] three' },
    ])

    const response = await client
      .get('/api/stats/task-checks')
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      checks: [
        { id: second!.id, at: second!.createdAt.toUTC().toISO(), count: 1 },
        { id: third!.id, at: third!.createdAt.toUTC().toISO(), count: 2 },
      ],
      next_since: third!.createdAt.toUTC().toISO(),
      has_more: false,
    })
  })

  test('starts at the since of the query string', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [, , third] = await writeHistory(user, [
      { at: minutesAgo(30), body: '- [ ] one\n- [ ] two' },
      { at: minutesAgo(20), body: '- [x] one\n- [ ] two' },
      { at: minutesAgo(10), body: '- [x] one\n- [x] two' },
    ])

    const response = await client
      .get('/api/stats/task-checks')
      .qs({ since: minutesAgo(15).toUTC().toISO() })
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(200)
    assert.deepEqual(
      response.body().checks.map((check: { id: string }) => check.id),
      [third!.id]
    )
  })

  test('answers an empty page to a user without history', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .get('/api/stats/task-checks')
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(200)
    assert.deepEqual(response.body().checks, [])
    assert.isFalse(response.body().has_more)
    assert.isTrue(DateTime.fromISO(response.body().next_since).isValid)
  })

  test('rejects "{$self}" as since')
    .with(['yesterday', '2026-06-15', '2026-06-15T12:00:00', '1750000000000', ''])
    .run(async ({ client }, since) => {
      const user = await UserFactory.create()

      const response = await client
        .get('/api/stats/task-checks')
        .qs({ since })
        .loginAs(user)
        .header(expectedUserHeader, user.id)

      response.assertStatus(422)
    })

  test('requires a session', async ({ client }) => {
    const response = await client.get('/api/stats/task-checks')

    response.assertStatus(401)
  })

  test("never answers the task checks of another user's notes", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await writeHistory(alice!, [
      { at: minutesAgo(20), body: '- [ ] private' },
      { at: minutesAgo(10), body: '- [x] private' },
    ])
    const since = minutesAgo(60).toUTC().toISO()!

    const response = await client
      .get('/api/stats/task-checks')
      .qs({ since })
      .loginAs(bob!)
      .header(expectedUserHeader, bob!.id)

    response.assertStatus(200)
    assert.deepEqual(response.body(), { checks: [], next_since: since, has_more: false })
  })

  test('is rate limited per user', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'stats',
      key: `user:${user.id}`,
      limit: apiRateLimits.statsPerUser,
    })

    const response = await client
      .get('/api/stats/task-checks')
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(429)
  })

  test('is rate limited per IP, whatever the account', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiterForTestClient({ name: 'stats_ip', limit: apiRateLimits.statsPerIp })

    const response = await client
      .get('/api/stats/task-checks')
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(429)
  })

  test('refuses a tab that holds the local data of another account', async ({ client }) => {
    const [alice, bob] = await UserFactory.createMany(2)

    const response = await client
      .get('/api/stats/task-checks')
      .loginAs(bob)
      .header(expectedUserHeader, alice.id)

    response.assertStatus(409)
  })
})
