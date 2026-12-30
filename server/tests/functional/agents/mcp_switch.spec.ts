import { test } from '@japa/runner'
import i18nManager from '@adonisjs/i18n/services/main'
import { planErrorCodes, type ApiErrorBody, type AuthUser } from '@calepin/shared'
import { agentErrorCodes } from '#constants/agents'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { usePlanEntitlements } from '#tests/utils/plans'
import { callTool, connectAgent, createAgentToken, mcpUrl } from '#tests/utils/agents'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'

/** A bare request to the MCP endpoint with a bearer token. */
function requestMcp(secret: string, method = 'POST') {
  return fetch(mcpUrl(), {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'Authorization': `Bearer ${secret}`,
    },
    body:
      method === 'POST'
        ? JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
        : undefined,
  })
}

test.group('MCP: switch of the account', (group) => {
  setupHttpGroup(group)

  test('is on for a new account, whose agents are served', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { secret } = await createAgentToken(user)

    const me = await client.get('/api/auth/me').loginAs(user)
    const response = await requestMcp(secret)

    assert.isTrue((me.body() as { data: AuthUser }).data.mcpEnabled)
    assert.equal(response.status, 200)
  })

  test('off, refuses every call with a clear message', async ({ assert }) => {
    const user = await UserFactory.merge({ mcpEnabled: false }).create()
    const { secret } = await createAgentToken(user)

    for (const method of ['POST', 'GET', 'DELETE']) {
      const response = await requestMcp(secret, method)
      assert.equal(response.status, 403, method)
      const body = (await response.json()) as ApiErrorBody
      assert.equal(body.code, agentErrorCodes.mcpDisabled)
      const key = `errors.${agentErrorCodes.mcpDisabled}`
      const messages = ['en', 'fr'].map((locale) => i18nManager.locale(locale).t(key))
      assert.oneOf(body.message, messages)
      assert.notInclude(messages, key)
    }
  })

  test('turned off then on again, the same token works', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await NotebookFactory.merge({ userId: user.id, name: 'Work' }).create()
    const { secret } = await createAgentToken(user)

    const off = await client.patch('/api/account').json({ mcpEnabled: false }).loginAs(user)
    const refused = await requestMcp(secret)
    const tokens = await client.get('/api/tokens').loginAs(user)
    const on = await client.patch('/api/account').json({ mcpEnabled: true }).loginAs(user)

    off.assertStatus(200)
    assert.isFalse((off.body() as { data: AuthUser }).data.mcpEnabled)
    assert.equal(refused.status, 403)
    assert.lengthOf((tokens.body() as { tokens: unknown[] }).tokens, 1)
    assert.isTrue((on.body() as { data: AuthUser }).data.mcpEnabled)
    const agent = await connectAgent(secret)
    const { isError } = await callTool(agent, 'list_notebooks')
    assert.isFalse(isError)
    await agent.close()
  })

  test("another user's switch has no effect", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const { secret } = await createAgentToken(alice!)

    await client.patch('/api/account').json({ mcpEnabled: false }).loginAs(bob!)
    const response = await requestMcp(secret)

    assert.equal(response.status, 200)
    const stored = await User.findOrFail(alice!.id)
    assert.isTrue(stored.mcpEnabled)
  })

  test('a plan without MCP access refuses whatever the switch says', async ({
    assert,
    cleanup,
  }) => {
    cleanup(usePlanEntitlements({ mcpAccess: false }))
    const [on, off] = await Promise.all([
      UserFactory.create(),
      UserFactory.merge({ mcpEnabled: false }).create(),
    ])

    for (const user of [on, off]) {
      const { secret } = await createAgentToken(user)
      const response = await requestMcp(secret)
      assert.equal(response.status, 403)
      const { code } = (await response.json()) as ApiErrorBody
      assert.equal(code, planErrorCodes.mcpNotIncluded)
    }
  })

  test('refuses what is not a boolean and stores nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    for (const mcpEnabled of ['off', 'true', 0]) {
      const response = await client
        .patch('/api/account')
        .json({ mcpEnabled, theme: 'nord' } as object)
        .loginAs(user)
      response.assertStatus(422)
    }

    const stored = await User.findOrFail(user.id)
    assert.isTrue(stored.mcpEnabled)
    assert.isNull(stored.theme)
  })

  test('cannot be changed by an agent: a session is required', async ({ client, assert }) => {
    const user = await UserFactory.merge({ mcpEnabled: false }).create()
    const { secret } = await createAgentToken(user)

    const response = await client
      .patch('/api/account')
      .bearerToken(secret)
      .json({ mcpEnabled: true })

    response.assertStatus(401)
    const stored = await User.findOrFail(user.id)
    assert.isFalse(stored.mcpEnabled)
  })
})
