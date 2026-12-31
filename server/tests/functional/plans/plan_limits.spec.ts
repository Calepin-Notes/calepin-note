import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import {
  attachmentErrorCodes,
  maxAttachmentBytes,
  planErrorCodes,
  tokenErrorCodes,
  type ApiErrorBody,
} from '@calepin/shared'
import i18nManager from '@adonisjs/i18n/services/main'
import { setupHttpGroup } from '#tests/utils/http'
import { usePlanEntitlements } from '#tests/utils/plans'
import { exhaustLimiter, pullAs, pushAs } from '#tests/utils/sync'
import { createAgentToken, mcpUrl } from '#tests/utils/agents'
import { imageBytes, uploadAs } from '#tests/utils/attachments'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'

async function tokenCount(userId: string): Promise<number> {
  const rows = await db.from('auth_access_tokens').where('tokenable_id', userId).count('* as total')
  return Number(rows[0].total)
}

/** A bare `initialize` call to the MCP endpoint with a bearer token. */
function initializeMcp(secret: string) {
  return fetch(mcpUrl(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'Authorization': `Bearer ${secret}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'raw', version: '1.0.0' },
      },
    }),
  })
}

test.group('Plans: MCP tokens', (group) => {
  setupHttpGroup(group)

  test('the free plan lets an account hold many tokens', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const names = ['one', 'two', 'three', 'four', 'five']

    for (const name of names) {
      const response = await client
        .post('/api/tokens')
        .json({ name, ability: 'read' })
        .loginAs(user)
      response.assertStatus(201)
    }

    assert.equal(await tokenCount(user.id), names.length)
  })

  test('refuses a token beyond the plan cap with 403', async ({ client, assert, cleanup }) => {
    cleanup(usePlanEntitlements({ maxAccessTokens: 1 }))
    const user = await UserFactory.create()
    await createAgentToken(user, { name: 'first' })

    const response = await client
      .post('/api/tokens')
      .json({ name: 'second', ability: 'read' })
      .loginAs(user)

    response.assertStatus(403)
    const body = response.body() as Partial<ApiErrorBody>
    assert.equal(body.code, tokenErrorCodes.tokenLimitReached)
    const key = `errors.${tokenErrorCodes.tokenLimitReached}`
    const messages = ['en', 'fr'].map((locale) => i18nManager.locale(locale).t(key))
    assert.oneOf(body.message, messages)
    assert.notInclude(messages, key)
    assert.equal(await tokenCount(user.id), 1)
  })

  test('a free account from after the opening of the paid plan holds 2 tokens', async ({
    client,
    assert,
  }) => {
    const free = await UserFactory.apply('cappedTokens').create()
    const pro = await UserFactory.apply('cappedTokens').apply('pro').create()
    const third = async (user: User) => {
      await createAgentToken(user, { name: 'one' })
      await createAgentToken(user, { name: 'two' })
      return client.post('/api/tokens').json({ name: 'three', ability: 'read' }).loginAs(user)
    }

    const [refused, accepted] = [await third(free), await third(pro)]

    refused.assertStatus(403)
    accepted.assertStatus(201)
    assert.equal(await tokenCount(free.id), 2)
  })

  test('the cap counts only the tokens of the account', async ({ client, cleanup }) => {
    cleanup(usePlanEntitlements({ maxAccessTokens: 1 }))
    const [alice, bob] = await UserFactory.createMany(2)
    await createAgentToken(alice!, { name: 'alice agent' })

    const response = await client
      .post('/api/tokens')
      .json({ name: 'bob agent', ability: 'read' })
      .loginAs(bob!)

    response.assertStatus(201)
  })

  test('a revoked token frees its place under the cap', async ({ client, cleanup }) => {
    cleanup(usePlanEntitlements({ maxAccessTokens: 1 }))
    const user = await UserFactory.create()
    const first = await createAgentToken(user, { name: 'first' })
    await client.delete(`/api/tokens/${first.id}`).loginAs(user)

    const response = await client
      .post('/api/tokens')
      .json({ name: 'second', ability: 'read' })
      .loginAs(user)

    response.assertStatus(201)
  })

  test('refuses a token when the plan has no MCP access', async ({ client, assert, cleanup }) => {
    cleanup(usePlanEntitlements({ mcpAccess: false }))
    const user = await UserFactory.create()

    const response = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read' })
      .loginAs(user)

    response.assertStatus(403)
    response.assertBodyContains({ code: planErrorCodes.mcpNotIncluded })
    assert.equal(await tokenCount(user.id), 0)
  })

  test('token creations follow the hourly limit of the plan', async ({ client, cleanup }) => {
    cleanup(usePlanEntitlements({ rateLimits: { tokenCreationsPerHour: 2 } }))
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'token_creation',
      key: `user:${user.id}`,
      limit: 2,
      duration: '1 hour',
    })

    const response = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read' })
      .loginAs(user)

    response.assertStatus(429)
  })
})

test.group('Plans: MCP server', (group) => {
  setupHttpGroup(group)

  test('refuses an agent when the plan has no MCP access', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    cleanup(usePlanEntitlements({ mcpAccess: false }))

    const response = await initializeMcp(secret)

    assert.equal(response.status, 403)
    const body = (await response.json()) as ApiErrorBody
    assert.equal(body.code, planErrorCodes.mcpNotIncluded)
    const key = `errors.${planErrorCodes.mcpNotIncluded}`
    const messages = ['en', 'fr'].map((locale) => i18nManager.locale(locale).t(key))
    assert.oneOf(body.message, messages)
    assert.notInclude(messages, key)
  })

  test('MCP requests follow the per-account limit of the plan', async ({ assert, cleanup }) => {
    cleanup(usePlanEntitlements({ rateLimits: { mcpPerMinute: 3 } }))
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    await exhaustLimiter({ name: 'mcp', key: `user:${user.id}`, limit: 3 })

    const response = await initializeMcp(secret)

    assert.equal(response.status, 429)
  })

  test('the free plan allows more MCP requests than that', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    await exhaustLimiter({ name: 'mcp', key: `user:${user.id}`, limit: 3 })

    const response = await initializeMcp(secret)

    assert.equal(response.status, 200)
  })
})

test.group('Plans: sync', (group) => {
  setupHttpGroup(group)

  test('pushes follow the per-account limit of the plan', async ({ client, cleanup }) => {
    cleanup(usePlanEntitlements({ rateLimits: { syncPushPerMinute: 2 } }))
    const user = await UserFactory.create()
    await exhaustLimiter({ name: 'sync_push', key: `user:${user.id}`, limit: 2 })

    const response = await pushAs(client, user, [])

    response.assertStatus(429)
  })

  test('the free plan allows more pushes than that', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({ name: 'sync_push', key: `user:${user.id}`, limit: 2 })

    const response = await pushAs(client, user, [])

    response.assertStatus(200)
  })

  test('pulls follow the per-account limit of the plan', async ({ client, cleanup }) => {
    cleanup(usePlanEntitlements({ rateLimits: { syncPullPerMinute: 2 } }))
    const user = await UserFactory.create()
    await exhaustLimiter({ name: 'sync_pull', key: `user:${user.id}`, limit: 2 })

    const response = await pullAs(client, user)

    response.assertStatus(429)
  })

  test('the free plan allows more pulls than that', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({ name: 'sync_pull', key: `user:${user.id}`, limit: 2 })

    const response = await pullAs(client, user)

    response.assertStatus(200)
  })
})

test.group('Plans: attachment quota', (group) => {
  setupHttpGroup(group)

  test('refuses an upload beyond the storage quota of the plan', async ({
    client,
    assert,
    cleanup,
  }) => {
    cleanup(usePlanEntitlements({ storageQuotaBytes: maxAttachmentBytes }))
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = await uploadAs(client, user, {
      noteId: note.id,
      bytes: imageBytes('image/png', maxAttachmentBytes - 10),
    })

    const second = await uploadAs(client, user, {
      noteId: note.id,
      bytes: imageBytes('image/png', 20),
    })

    first.assertStatus(201)
    second.assertStatus(413)
    assert.equal((second.body() as Partial<ApiErrorBody>).code, attachmentErrorCodes.quotaExceeded)
  })
})
