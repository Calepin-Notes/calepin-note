import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import ToolRunner from '#mcp/tool_runner'
import { UserFactory } from '#database/factories/user_factory'
import { createAgentToken } from '#tests/utils/agents'

test.group('ToolRunner', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('refuses a call whose token was revoked after authentication', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
    await db.from('auth_access_tokens').where('id', tokenId).delete()
    const runner = await app.container.make(ToolRunner)
    let worked = false

    const result = await runner.run(
      { user, tokenId, tokenName: 'agent', canWrite: true },
      { tool: 'create_note', action: 'write', writes: true },
      async () => {
        worked = true
        return { data: {}, noteId: null }
      }
    )

    assert.isTrue(result.isError)
    assert.include(JSON.parse((result.content[0] as { text: string }).text), {
      error: 'E_TOKEN_REVOKED',
    })
    assert.isFalse(worked)
    assert.lengthOf(await db.from('agent_activity').where('user_id', user.id), 0)
  })
})
