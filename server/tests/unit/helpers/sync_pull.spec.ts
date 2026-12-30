import { test } from '@japa/runner'
import { pullOnlyEntities, syncEntities } from '@calepin/shared'
import { entitiesToPull, mergePullPages } from '#helpers/sync_pull'

const change = (entity: 'notes' | 'tags', syncSeq: number) => ({ entity, row: { syncSeq } })

test.group('helpers / sync_pull', () => {
  test('merges the pages of every table in sync_seq order', ({ assert }) => {
    const page = mergePullPages([[change('notes', 5), change('notes', 9)], [change('tags', 7)]], {
      since: 0,
      limit: 10,
    })

    assert.deepEqual(
      page.changes.map((item) => item.row.syncSeq),
      [5, 7, 9]
    )
    assert.equal(page.nextSeq, 9)
    assert.isFalse(page.hasMore)
  })

  test('cuts at the limit and reports more', ({ assert }) => {
    const page = mergePullPages([[change('notes', 1), change('notes', 4)], [change('tags', 2)]], {
      since: 0,
      limit: 2,
    })

    assert.deepEqual(
      page.changes.map((item) => item.row.syncSeq),
      [1, 2]
    )
    assert.equal(page.nextSeq, 2)
    assert.isTrue(page.hasMore)
  })

  test('an empty page keeps the cursor', ({ assert }) => {
    assert.deepEqual(mergePullPages([[], []], { since: 42, limit: 10 }), {
      changes: [],
      nextSeq: 42,
      hasMore: false,
    })
  })

  test('reads the optional tables only when the client asks for them', ({ assert }) => {
    const none = {
      includeActivity: false,
      includeAttachments: false,
      includeShares: false,
      includeAssistantPrompts: false,
    }
    const always = syncEntities.filter((entity) => entity !== 'assistant_prompts')
    assert.deepEqual(entitiesToPull(none), always)
    assert.deepEqual(entitiesToPull({ ...none, includeAssistantPrompts: true }), syncEntities)
    assert.deepEqual(entitiesToPull({ ...none, includeActivity: true }), [
      ...always,
      'agent_activity',
    ])
    assert.deepEqual(entitiesToPull({ ...none, includeAttachments: true }), [
      ...always,
      'attachments',
    ])
    assert.deepEqual(entitiesToPull({ ...none, includeShares: true }), [
      ...always,
      'shared_notes',
    ])
    assert.deepEqual(
      entitiesToPull({
        includeActivity: true,
        includeAttachments: true,
        includeShares: true,
        includeAssistantPrompts: true,
      }),
      [...syncEntities, ...pullOnlyEntities]
    )
  })
})
