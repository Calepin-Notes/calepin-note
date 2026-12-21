import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { planCatalogue } from '#constants/plans'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { callTool, connectAgent, createAgentToken, mcpUrl } from '#tests/utils/agents'

const freeRateLimits = planCatalogue.free.rateLimits

const initialize = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'raw', version: '1.0.0' },
  },
}

function rawMcp(headers: Record<string, string>, method = 'POST') {
  return fetch(mcpUrl(), {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      ...headers,
    },
    body: method === 'POST' ? JSON.stringify(initialize) : undefined,
  })
}

test.group('MCP: authentication', (group) => {
  setupHttpGroup(group)

  test('refuses a request without a token, with a bearer challenge', async ({ assert }) => {
    const response = await rawMcp({})

    assert.equal(response.status, 401)
    assert.match(response.headers.get('www-authenticate') ?? '', /^Bearer/)
  })

  test('refuses an unknown or malformed token', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const forged = await rawMcp({ Authorization: `Bearer ${secret}x` })
    const garbage = await rawMcp({ Authorization: 'Bearer nope' })

    assert.equal(forged.status, 401)
    assert.equal(garbage.status, 401)
  })

  test('refuses a session cookie: the MCP endpoint takes tokens only', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.post('/mcp').json(initialize).loginAs(user)

    response.assertStatus(401)
  })

  test('refuses a browser request from another site', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const response = await rawMcp({
      Authorization: `Bearer ${secret}`,
      Origin: 'https://evil.example',
    })

    assert.equal(response.status, 403)
  })

  test('accepts a request from a page of the same site', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const response = await rawMcp({
      Authorization: `Bearer ${secret}`,
      Origin: mcpUrl().origin,
    })

    assert.equal(response.status, 200)
  })

  test('tells the agent at initialize to keep the context of a project in its notebook', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const response = await rawMcp({ Authorization: `Bearer ${secret}` })
    const text = await response.text()
    const message = JSON.parse(
      text.trim().startsWith('{') ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? '{}')
    )

    assert.include(message.result.instructions, 'A project usually has its own notebook')
    assert.include(message.result.instructions, 'rather than in files')
  })

  test('records when a token was last used', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id, secret } = await createAgentToken(user)

    await rawMcp({ Authorization: `Bearer ${secret}` })

    const row = await db.from('auth_access_tokens').where('id', id).firstOrFail()
    assert.isNotNull(row.last_used_at)
  })

  test('answers 405 to the session operations of stateful servers', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const response = await rawMcp({ Authorization: `Bearer ${secret}` }, 'GET')

    assert.equal(response.status, 405)
  })

  test('limits the requests of an account', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    await exhaustLimiter({
      name: 'mcp',
      key: `user:${user.id}`,
      limit: freeRateLimits.mcpPerMinute,
    })

    const response = await rawMcp({ Authorization: `Bearer ${secret}` })

    assert.equal(response.status, 429)
  })
})

test.group('MCP: token abilities', (group) => {
  setupHttpGroup(group)

  test('a read token only sees the read tools', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user, { ability: 'read' })
    const agent = await connectAgent(secret)

    const { tools } = await agent.listTools()

    assert.sameMembers(
      tools.map((tool) => tool.name),
      [
        'search_notes',
        'read_note',
        'list_notebooks',
        'list_tags',
        'list_templates',
        'list_attachments',
        'read_attachment',
      ]
    )
    assert.isTrue(tools.every((tool) => tool.annotations?.readOnlyHint === true))
    await agent.close()
  })

  test('a read token cannot call a write tool', async ({ assert }) => {
    const user = await UserFactory.create()
    await NotebookFactory.merge({ userId: user.id }).create()
    const { secret } = await createAgentToken(user, { ability: 'read' })
    const agent = await connectAgent(secret)

    await assert.rejects(
      () => agent.callTool({ name: 'create_note', arguments: { title: 'Nope' } }),
      /Tool create_note not found/
    )

    const notes = await db.from('notes').where('user_id', user.id)
    assert.lengthOf(notes, 0)
    await agent.close()
  })

  test('a read_write token sees every tool, none deleting for good', async ({ assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)
    const agent = await connectAgent(secret)

    const { tools } = await agent.listTools()
    const names = tools.map((tool) => tool.name)

    assert.lengthOf(names, 16)
    assert.isFalse(names.some((name) => name.startsWith('delete')))
    await agent.close()
  })

  test('the user id never comes from the agent', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await NotebookFactory.merge({ userId: alice!.id, isDefault: true }).create()
    const { secret } = await createAgentToken(alice!)
    const agent = await connectAgent(secret)

    const { data } = await callTool(agent, 'create_note', { title: 'Mine', user_id: bob!.id })

    const row = await db.from('notes').where('id', data.id).firstOrFail()
    assert.equal(row.user_id, alice!.id)
    await agent.close()
  })
})
