import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import AgentActivityTransformer from '#transformers/agent_activity_transformer'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'

test.group('AgentActivityTransformer', () => {
  test('matches the shared AgentActivity shape', async ({ assert }) => {
    const activity = await AgentActivityFactory.merge({
      id: '0190c0de-0000-7000-8000-000000000010',
      userId: '0190c0de-0000-7000-8000-000000000011',
      syncSeq: 42,
      tokenId: 3,
      tokenName: 'claude-code',
      tool: 'read_note',
      action: 'read',
      noteId: '0190c0de-0000-7000-8000-000000000012',
      createdAt: DateTime.fromISO('2026-12-09T08:00:00.000Z'),
    }).make()

    assert.deepEqual(new AgentActivityTransformer(activity).toObject(), {
      id: '0190c0de-0000-7000-8000-000000000010',
      user_id: '0190c0de-0000-7000-8000-000000000011',
      sync_seq: 42,
      token_id: 3,
      token_name: 'claude-code',
      tool: 'read_note',
      action: 'read',
      note_id: '0190c0de-0000-7000-8000-000000000012',
      created_at: '2026-12-09T08:00:00.000Z',
    })
  })

  test('keeps the token name of a revoked token and a call on no note', async ({ assert }) => {
    const activity = await AgentActivityFactory.merge({
      tokenId: null,
      noteId: null,
      createdAt: DateTime.now(),
    }).make()

    const output = new AgentActivityTransformer(activity).toObject()

    assert.isNull(output.token_id)
    assert.isNull(output.note_id)
    assert.equal(output.token_name, activity.tokenName)
  })
})
