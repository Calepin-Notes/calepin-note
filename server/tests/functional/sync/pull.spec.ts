import { test } from '@japa/runner'
import { defaultPullLimit, maxPullLimit, type SyncPullResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { insertManyNotes, pullAs } from '#tests/utils/sync'

test.group('Sync pull', (group) => {
  setupHttpGroup(group)

  test('returns every kind of change ordered by sync_seq, deletions included', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: notebook.id }).create()
    const tag = await TagFactory.merge({ userId: user.id }).apply('deleted').create()
    const link = await NoteTagFactory.merge({
      userId: user.id,
      noteId: note.id,
      tagId: tag.id,
    }).create()
    const template = await TemplateFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user)

    response.assertStatus(200)
    const body = response.body() as SyncPullResponse
    assert.deepEqual(
      body.changes.map((change) => [change.entity, change.data.id]),
      [
        ['notebooks', notebook.id],
        ['notes', note.id],
        ['tags', tag.id],
        ['note_tags', link.id],
        ['templates', template.id],
      ]
    )
    assert.isString(body.changes[2]?.data.deleted_at)
    assert.equal(body.next_seq, template.syncSeq)
    assert.isFalse(body.has_more)
  })

  test('sends notes in the exact shape of the shared Note type', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).apply('trashed').create()

    const response = await pullAs(client, user, { since: note.syncSeq - 1 })

    const [change] = (response.body() as SyncPullResponse).changes
    assert.deepEqual(Object.keys(change!.data).sort(), [
      'agent_unread',
      'body',
      'created_at',
      'deleted_at',
      'id',
      'notebook_id',
      'pinned',
      'revision',
      'status',
      'sync_seq',
      'title',
      'trashed_at',
      'updated_at',
      'user_id',
    ])
    assert.match(change!.data.trashed_at as string, /^\d{4}-\d{2}-\d{2}T.*Z$/)
  })

  test('only returns changes after the cursor', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const first = await NotebookFactory.merge({ userId: user.id }).create()
    const second = await NotebookFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user, { since: first.syncSeq })

    const body = response.body() as SyncPullResponse
    assert.deepEqual(
      body.changes.map((change) => change.data.id),
      [second.id]
    )
  })

  test('an empty page keeps the cursor', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await pullAs(client, user, { since: 123 })

    assert.deepEqual(response.body(), { changes: [], next_seq: 123, has_more: false })
  })

  test('pages with limit, next_seq and has_more', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebooks = await NotebookFactory.merge({ userId: user.id }).createMany(3)

    const response = await pullAs(client, user, { limit: 2 })

    const body = response.body() as SyncPullResponse
    assert.lengthOf(body.changes, 2)
    assert.equal(body.next_seq, notebooks[1]!.syncSeq)
    assert.isTrue(body.has_more)
  })

  test(`refuses a limit above ${maxPullLimit} or a negative cursor`, async ({ client }) => {
    const user = await UserFactory.create()

    const tooLarge = await pullAs(client, user, { limit: maxPullLimit + 1 })
    const negative = await pullAs(client, user, { since: -1 })

    tooLarge.assertStatus(422)
    negative.assertStatus(422)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.get('/api/sync/pull')

    response.assertStatus(401)
  })

  test('first load of an empty device with 5 000 notes', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    await insertManyNotes(user, notebook.id, 5000)
    const ids: string[] = []
    const seqs: number[] = []
    let since = 0
    let hasMore = true
    let pages = 0
    const startedAt = performance.now()

    // Pages are fetched one after the other, like the sync engine does.
    while (hasMore) {
      const response = await pullAs(client, user, { since })
      const body = response.body() as SyncPullResponse
      ids.push(...body.changes.map((change) => change.data.id as string))
      seqs.push(...body.changes.map((change) => change.data.sync_seq as number))
      since = body.next_seq
      hasMore = body.has_more
      pages++
    }

    const elapsed = performance.now() - startedAt
    assert.lengthOf(ids, 5001)
    assert.equal(new Set(ids).size, 5001)
    assert.isTrue(seqs.every((seq, index) => index === 0 || seq > seqs[index - 1]!))
    assert.equal(pages, Math.ceil(5001 / defaultPullLimit))
    assert.isBelow(elapsed, 10_000)
  }).timeout(60_000)
})
