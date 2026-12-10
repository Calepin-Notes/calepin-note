import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { SyncPullResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { mutation, notePayload, pullAs, pushAs } from '#tests/utils/sync'
import { deleteAttachmentAs, downloadAs, uploadAs } from '#tests/utils/attachments'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'

test.group('Attachments in the sync', (group) => {
  setupHttpGroup(group)

  test('are pulled with include_attachments, after their note', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const attachment = await AttachmentFactory.merge({ userId: user.id, noteId: note.id }).create()

    const response = await pullAs(client, user, { include_attachments: true })

    const { changes } = response.body() as SyncPullResponse
    assert.deepEqual(changes.map((change) => [change.entity, change.data.id]).slice(-2), [
      ['notes', note.id],
      ['attachments', attachment.id],
    ])
  })

  test('are left out when the client does not ask for them', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await AttachmentFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user)

    const { changes } = response.body() as SyncPullResponse
    assert.notExists(changes.find((change) => (change.entity as string) === 'attachments'))
  })

  test('come back from since=0 for a client that first pulled without the flag', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const attachment = await AttachmentFactory.merge({ userId: user.id }).create()
    await NoteFactory.merge({ userId: user.id }).create()
    const firstPull = await pullAs(client, user)
    const without = firstPull.body() as SyncPullResponse

    const resumed = await pullAs(client, user, {
      since: without.next_seq,
      include_attachments: true,
    })
    const fromStart = await pullAs(client, user, { since: 0, include_attachments: true })

    // The cursor is global: the old row is behind it, only since=0 returns it.
    assert.lengthOf((resumed.body() as SyncPullResponse).changes, 0)
    const ids = (fromStart.body() as SyncPullResponse).changes.map((change) => change.data.id)
    assert.include(ids, attachment.id)
  })

  test('are never pulled by another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await AttachmentFactory.merge({ userId: alice!.id }).create()

    const response = await pullAs(client, bob!, { include_attachments: true })

    const { changes } = response.body() as SyncPullResponse
    assert.notExists(changes.find((change) => (change.entity as string) === 'attachments'))
  })

  test('show their deletion to the other devices', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    await uploadAs(client, user, { id, noteId: note.id })
    const first = await pullAs(client, user, { include_attachments: true })
    const before = first.body() as SyncPullResponse
    await deleteAttachmentAs(client, user, id)

    const after = await pullAs(client, user, {
      since: before.next_seq,
      include_attachments: true,
    })

    const { changes } = after.body() as SyncPullResponse
    assert.lengthOf(changes, 1)
    assert.equal(changes[0]!.entity as string, 'attachments')
    assert.isString(changes[0]!.data.deleted_at)
  })

  test('cannot be pushed by a client', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'attachments' as never,
        id,
        data: { note_id: uuidv7(), filename: 'x.png' },
      }),
    ])

    response.assertStatus(422)
    assert.lengthOf(await db.from('attachments').where('id', id), 0)
  })

  test('are deleted with their note when a push deletes it', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: notebook.id }).create()
    const other = await NoteFactory.merge({ userId: user.id, notebookId: notebook.id }).create()
    const id = uuidv7()
    const keptId = uuidv7()
    await uploadAs(client, user, { id, noteId: note.id })
    await uploadAs(client, user, { id: keptId, noteId: other.id })

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        op: 'delete',
        baseRevision: note.revision,
        data: notePayload(note.id, notebook.id),
      }),
    ])

    response.assertStatus(200)
    const rows = await db.from('attachments').select('id', 'deleted_at')
    assert.isNotNull(rows.find((row) => row.id === id)!.deleted_at)
    assert.isNull(rows.find((row) => row.id === keptId)!.deleted_at)
    const removed = await downloadAs(client, user, id)
    const kept = await downloadAs(client, user, keptId)
    removed.assertStatus(404)
    kept.assertStatus(200)
  })
})
