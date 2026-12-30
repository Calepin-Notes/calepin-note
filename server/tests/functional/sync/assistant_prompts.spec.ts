import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import { entityFieldLimits, type SyncPullResponse, type SyncPushResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { assistantPromptPayload, countRows, mutation, pullAs, pushAs } from '#tests/utils/sync'

const table = 'assistant_prompts'

/** The user's own prompts of the AI assistant, synced like any entity (issue #134). */
test.group('Sync: prompts of the AI assistant', (group) => {
  setupHttpGroup(group)

  test('a pushed prompt is stored and pulled by the other devices', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()
    const data = assistantPromptPayload(id, { name: 'Translate', instruction: 'Into English.' })

    const pushed = await pushAs(client, user, [mutation({ entity: table, id, data })])
    const pulled = await pullAs(client, user, { include_assistant_prompts: true })

    assert.equal((pushed.body() as SyncPushResponse).results[0]?.status, 'accepted')
    const [change] = (pulled.body() as SyncPullResponse).changes
    assert.equal(change?.entity, table)
    assert.containsSubset(change?.data, {
      id,
      user_id: user.id,
      name: 'Translate',
      instruction: 'Into English.',
      revision: 1,
      deleted_at: null,
    })
  })

  test('the same prompt sent again under a new mutation makes no second row', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const id = uuidv7()
    const data = assistantPromptPayload(id)
    await pushAs(client, user, [mutation({ entity: table, id, data })])

    const again = await pushAs(client, user, [mutation({ entity: table, id, data })])

    assert.equal((again.body() as SyncPushResponse).results[0]?.status, 'conflict')
    assert.equal(await countRows(table, user.id), 1)
  })

  test('an edit and a deletion are accepted on the current revision', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { id } = await AssistantPromptFactory.merge({ userId: user.id }).create()
    const deletedAt = new Date().toISOString()

    await pushAs(client, user, [
      mutation({
        entity: table,
        id,
        baseRevision: 1,
        data: assistantPromptPayload(id, { name: 'Edited' }),
      }),
    ])
    await pushAs(client, user, [
      mutation({
        entity: table,
        id,
        op: 'delete',
        baseRevision: 2,
        data: assistantPromptPayload(id, { name: 'Edited', deleted_at: deletedAt }),
      }),
    ])

    const row = await db.from(table).where('id', id).first()
    assert.equal(row.name, 'Edited')
    assert.equal(row.revision, 3)
    assert.isNotNull(row.deleted_at)
  })

  test('a pull that does not ask for them leaves them out and does not count them', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const template = await TemplateFactory.merge({ userId: user.id }).create()
    await AssistantPromptFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user)

    const body = response.body() as SyncPullResponse
    assert.deepEqual(
      body.changes.map((change) => change.entity),
      ['templates']
    )
    assert.equal(body.next_seq, template.syncSeq)
  })

  const refused: Array<[string, Record<string, unknown>]> = [
    ['an empty name', { name: '' }],
    ['a missing instruction', { instruction: undefined }],
    ['a name over the limit', { name: 'n'.repeat(entityFieldLimits.promptName + 1) }],
    [
      'an instruction over the limit',
      { instruction: 'i'.repeat(entityFieldLimits.promptInstruction + 1) },
    ],
    ['an unknown field such as a key', { api_key: 'sk-secret' }],
  ]

  for (const [label, overrides] of refused) {
    test(`${label} is rejected as invalid, nothing stored`, async ({ client, assert }) => {
      const user = await UserFactory.create()
      const id = uuidv7()

      const response = await pushAs(client, user, [
        mutation({ entity: table, id, data: assistantPromptPayload(id, overrides) }),
      ])

      assert.containsSubset((response.body() as SyncPushResponse).results[0], {
        status: 'rejected',
        reason: 'invalid',
      })
      assert.equal(await countRows(table, user.id), 0)
    })
  }

  test("another user's prompts are neither pulled nor written", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const prompt = await AssistantPromptFactory.merge({ userId: alice!.id, name: 'Mine' }).create()

    const pulled = await pullAs(client, bob!, { include_assistant_prompts: true })
    const pushed = await pushAs(client, bob!, [
      mutation({
        entity: table,
        id: prompt.id,
        baseRevision: 1,
        data: assistantPromptPayload(prompt.id, { name: 'hacked' }),
      }),
    ])

    assert.deepEqual((pulled.body() as SyncPullResponse).changes, [])
    assert.containsSubset((pushed.body() as SyncPushResponse).results[0], {
      status: 'rejected',
      reason: 'not_found',
    })
    const row = await db.from(table).where('id', prompt.id).first()
    assert.equal(row.name, 'Mine')
  })
})
