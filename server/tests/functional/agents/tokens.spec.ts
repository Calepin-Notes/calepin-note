import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import {
  accessTokenPrefix,
  maxTokenNameLength,
  tokenErrorCodes,
  type AccessTokensResponse,
  type CreatedAccessTokenResponse,
} from '@calepin/shared'
import { planCatalogue } from '#constants/plans'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { connectAgent, createAgentToken, mcpUrl } from '#tests/utils/agents'

const freeRateLimits = planCatalogue.free.rateLimits

async function tokenCount(userId: string): Promise<number> {
  const rows = await db.from('auth_access_tokens').where('tokenable_id', userId).count('* as total')
  return Number(rows[0].total)
}

test.group('Tokens: list', (group) => {
  setupHttpGroup(group)

  test('lists the user tokens, newest first, without secret nor hash', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    await createAgentToken(user, { name: 'first', ability: 'read' })
    await createAgentToken(user, { name: 'second' })

    const response = await client.get('/api/tokens').loginAs(user)

    response.assertStatus(200)
    const { tokens } = response.body() as AccessTokensResponse
    assert.deepEqual(
      tokens.map((token) => [token.name, token.ability, token.last_used_at]),
      [
        ['second', 'read_write', null],
        ['first', 'read', null],
      ]
    )
    assert.deepEqual(Object.keys(tokens[0]!).sort(), [
      'ability',
      'created_at',
      'id',
      'last_used_at',
      'name',
    ])
  })

  test('never lists the tokens of another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await createAgentToken(alice!, { name: 'alice agent' })

    const response = await client.get('/api/tokens').loginAs(bob!)

    response.assertStatus(200)
    assert.deepEqual((response.body() as AccessTokensResponse).tokens, [])
  })

  test('requires a session', async ({ client }) => {
    const response = await client.get('/api/tokens')

    response.assertStatus(401)
  })

  test('refuses a bearer token: tokens never manage tokens', async ({ client }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const response = await client.get('/api/tokens').bearerToken(secret)

    response.assertStatus(401)
  })
})

test.group('Tokens: create', (group) => {
  setupHttpGroup(group)

  test('creates a token and shows its secret once', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/tokens')
      .json({ name: '  laptop agent ', ability: 'read' })
      .loginAs(user)

    response.assertStatus(201)
    const { token, secret } = response.body() as CreatedAccessTokenResponse
    assert.equal(token.name, 'laptop agent')
    assert.equal(token.ability, 'read')
    assert.isTrue(secret.startsWith(accessTokenPrefix))
    const stored = await db.from('auth_access_tokens').where('id', token.id).firstOrFail()
    assert.notInclude(JSON.stringify(stored), secret)
    const listed = await client.get('/api/tokens').loginAs(user)
    assert.notInclude(JSON.stringify(listed.body()), secret)
  })

  test('the new secret works on the MCP endpoint', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const response = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read_write' })
      .loginAs(user)

    const agent = await connectAgent((response.body() as CreatedAccessTokenResponse).secret)

    const { tools } = await agent.listTools()
    assert.isNotEmpty(tools)
    await agent.close()
  })

  test('rejects an invalid payload and creates nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const invalid = [
      { name: '', ability: 'read' },
      { name: '   ', ability: 'read' },
      { name: 'x'.repeat(maxTokenNameLength + 1), ability: 'read' },
      { name: 'agent', ability: 'admin' },
      { name: 'agent' },
    ]
    for (const payload of invalid) {
      const response = await client.post('/api/tokens').json(payload).loginAs(user)
      response.assertStatus(422)
    }

    assert.equal(await tokenCount(user.id), 0)
  })

  test('refuses a name already used by the same user, ignoring others', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await createAgentToken(alice!, { name: 'agent' })

    const taken = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read' })
      .loginAs(alice!)
    const elsewhere = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read' })
      .loginAs(bob!)

    taken.assertStatus(409)
    taken.assertBodyContains({ code: tokenErrorCodes.tokenNameTaken })
    elsewhere.assertStatus(201)
    assert.equal(await tokenCount(alice!.id), 1)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.post('/api/tokens').json({ name: 'agent', ability: 'read' })

    response.assertStatus(401)
  })

  test('limits token creations per account', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'token_creation',
      key: `user:${user.id}`,
      limit: freeRateLimits.tokenCreationsPerHour,
      duration: '1 hour',
    })

    const response = await client
      .post('/api/tokens')
      .json({ name: 'agent', ability: 'read' })
      .loginAs(user)

    response.assertStatus(429)
    assert.equal(await tokenCount(user.id), 0)
  })
})

test.group('Tokens: revoke', (group) => {
  setupHttpGroup(group)

  test('revokes a token, which stops working at once', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { id, secret } = await createAgentToken(user)

    const response = await client.delete(`/api/tokens/${id}`).loginAs(user)

    response.assertStatus(204)
    assert.equal(await tokenCount(user.id), 0)
    const denied = await fetch(mcpUrl(), {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    assert.equal(denied.status, 401)
  })

  test('treats a token of another user as missing', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const { id } = await createAgentToken(alice!)

    const response = await client.delete(`/api/tokens/${id}`).loginAs(bob!)

    response.assertStatus(404)
    response.assertBodyContains({ code: tokenErrorCodes.tokenNotFound })
    assert.equal(await tokenCount(alice!.id), 1)
  })

  test('answers 404 for an unknown token', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.delete('/api/tokens/999999').loginAs(user)

    response.assertStatus(404)
  })

  test('requires a session', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { id } = await createAgentToken(user)

    const response = await client.delete(`/api/tokens/${id}`)

    response.assertStatus(401)
    assert.equal(await tokenCount(user.id), 1)
  })
})
