import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { SyncPullResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { pullAs, pushAs } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'

test.group('Agent activity in the sync', (group) => {
  setupHttpGroup(group)

  test('is pulled with the other changes, in sync_seq order', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const activity = await AgentActivityFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user, { include_activity: true })

    const { changes } = response.body() as SyncPullResponse
    assert.deepEqual(
      changes.map((change) => [change.entity, change.data.id]),
      [
        ['notebooks', notebook.id],
        ['agent_activity', activity.id],
      ]
    )
  })

  test('is never pulled by another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await AgentActivityFactory.merge({ userId: alice!.id }).create()

    const response = await pullAs(client, bob!, { include_activity: true })

    assert.deepEqual((response.body() as SyncPullResponse).changes, [])
  })

  test('is left out for a client that does not ask for it', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    await AgentActivityFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user)

    const body = response.body() as SyncPullResponse
    assert.deepEqual(
      body.changes.map((change) => [change.entity, change.data.id]),
      [['notebooks', notebook.id]]
    )
    assert.isFalse(body.has_more)
  })

  test('cannot be pushed by a client', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      {
        mutation_id: uuidv7(),
        entity: 'agent_activity' as never,
        op: 'upsert',
        id,
        base_revision: null,
        data: { token_name: 'forged', tool: 'read_note', action: 'read' },
      },
    ])

    response.assertStatus(422)
    assert.lengthOf(await db.from('agent_activity').where('id', id), 0)
  })
})
