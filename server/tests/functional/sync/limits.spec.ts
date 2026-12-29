import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import {
  entityFieldLimits,
  expectedUserHeader,
  maxPushBytes,
  type SyncPushResponse,
} from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { planCatalogue } from '#constants/plans'
import { postDeclaringLength, setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import {
  countRows,
  exhaustLimiter,
  mutation,
  notePayload,
  pullAs,
  pushAs,
  exhaustLimiterForTestClient,
} from '#tests/utils/sync'

const freeRateLimits = planCatalogue.free.rateLimits

test.group('Sync rate limits', (group) => {
  setupHttpGroup(group)

  test('sync routes are rate limited per IP, whatever the account', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiterForTestClient({
      name: 'sync_ip',
      limit: apiRateLimits.syncPerIp,
    })

    const push = await pushAs(client, user, [])
    const pull = await pullAs(client, user)

    push.assertStatus(429)
    pull.assertStatus(429)
  })

  test('a refused sync request says when to come back', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await exhaustLimiterForTestClient({
      name: 'sync_ip',
      limit: apiRateLimits.syncPerIp,
    })

    const response = await pullAs(client, user)

    const seconds = Number(response.header('retry-after'))
    assert.isTrue(Number.isInteger(seconds))
    assert.isAbove(seconds, 0)
    assert.isAtMost(seconds, 60)
  })

  test('the IP limit leaves other addresses alone', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'sync_ip',
      key: 'ip:203.0.113.7',
      limit: apiRateLimits.syncPerIp,
    })

    const response = await pullAs(client, user)

    response.assertStatus(200)
  })

  test('pulls have their own, larger per-user budget than pushes', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'sync_push',
      key: `user:${user.id}`,
      limit: freeRateLimits.syncPushPerMinute,
    })

    const push = await pushAs(client, user, [])
    const pull = await pullAs(client, user)

    push.assertStatus(429)
    pull.assertStatus(200)
    assert.isAbove(freeRateLimits.syncPullPerMinute, freeRateLimits.syncPushPerMinute)
  })

  test('pulls are rate limited per user', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'sync_pull',
      key: `user:${user.id}`,
      limit: freeRateLimits.syncPullPerMinute,
    })

    const response = await pullAs(client, user)

    response.assertStatus(429)
  })
})

test.group('Request body limits', (group) => {
  setupHttpGroup(group)

  test('a JSON body over 1 MB is refused with 413 outside the sync push', async ({ client }) => {
    const response = await client
      .post('/api/auth/login')
      .json({ email: 'someone@example.test', password: 'x'.repeat(1024 * 1024 + 1) })

    response.assertStatus(413)
  })

  test('a push of several megabytes is accepted', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const body = 'x'.repeat(entityFieldLimits.body / 2)
    const mutations = Array.from({ length: 2 }, () => {
      const id = uuidv7()
      return mutation({ entity: 'notes', id, data: notePayload(id, notebook.id, { body }) })
    })
    assert.isAbove(JSON.stringify({ mutations }).length, 5_000_000)

    const response = await pushAs(client, user, mutations)

    response.assertStatus(200)
    const { results } = response.body() as SyncPushResponse
    assert.deepEqual(
      results.map((result) => result.status),
      ['accepted', 'accepted']
    )
    assert.equal(await countRows('notes', user.id), 2)
  })

  test('a push declaring more than the server limit is refused with 413, nothing stored', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const body = 'x'.repeat(entityFieldLimits.body)
    const mutations = Array.from({ length: 5 }, () => {
      const id = uuidv7()
      return mutation({ entity: 'notes', id, data: notePayload(id, notebook.id, { body }) })
    })
    const length = Buffer.byteLength(JSON.stringify({ mutations }))
    assert.isAbove(length, maxPushBytes)

    const status = await postDeclaringLength('/api/sync/push', length)

    assert.equal(status, 413)
    assert.equal(await countRows('notes', user.id), 0)
  })
})

test.group('Sync pull cursor bounds', (group) => {
  setupHttpGroup(group)

  test('a cursor beyond the largest safe integer is refused with 422', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .get('/api/sync/pull?since=1e20')
      .loginAs(user)
      .header(expectedUserHeader, user.id)

    response.assertStatus(422)
  })

  test('the largest safe integer is still a valid cursor', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await pullAs(client, user, { since: Number.MAX_SAFE_INTEGER })

    response.assertStatus(200)
    assert.equal(response.body().next_seq, Number.MAX_SAFE_INTEGER)
  })
})
