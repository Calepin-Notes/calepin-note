import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import AttachmentStorage from '#services/attachment_storage'
import { mutation, notePayload, pushAs } from '#tests/utils/sync'

const deletedAt = '2026-05-06T07:08:09.000Z'

async function attachmentRow(id: string) {
  const row = await db.from('attachments').where('id', id).first()
  return row as { deleted_at: string | null; revision: number; sync_seq: number }
}

test.group('Sync push: attachments follow their note', (group) => {
  setupHttpGroup(group)

  test('deleting a note tombstones its attachments and keeps their files', async ({
    client,
    assert,
  }) => {
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const attachment = await AttachmentFactory.merge({ userId: user.id, noteId: note.id }).create()
    await storage.write(user.id, attachment.id, Buffer.from('bytes'))

    await pushAs(client, user, [
      mutation({ entity: 'notes', id: note.id, op: 'delete', baseRevision: 1, data: {} }),
    ])
    await new Promise((resolve) => setTimeout(resolve, 50))

    const row = await attachmentRow(attachment.id)
    assert.isNotNull(row.deleted_at)
    assert.isTrue(await storage.exists(user.id, attachment.id))
  })

  test('resurrecting a deleted note restores its attachments, files included', async ({
    client,
    assert,
  }) => {
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const attachment = await AttachmentFactory.merge({ userId: user.id, noteId: note.id }).create()
    await storage.write(user.id, attachment.id, Buffer.from('bytes'))
    const data = notePayload(note.id, note.notebookId)
    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: { ...data, deleted_at: deletedAt },
      }),
    ])
    const tombstoned = await attachmentRow(attachment.id)

    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 2,
        data: { ...data, deleted_at: null },
      }),
    ])
    await new Promise((resolve) => setTimeout(resolve, 50))

    const restored = await attachmentRow(attachment.id)
    assert.isNull(restored.deleted_at)
    assert.isAbove(restored.revision, tombstoned.revision)
    assert.isAbove(restored.sync_seq, tombstoned.sync_seq)
    assert.isTrue(await storage.exists(user.id, attachment.id))
  })

  test('an attachment deleted on its own stays deleted when the note comes back', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const alone = await AttachmentFactory.merge({ userId: user.id, noteId: note.id })
      .apply('deleted')
      .create()
    const data = notePayload(note.id, note.notebookId)
    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: { ...data, deleted_at: deletedAt },
      }),
    ])

    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 2,
        data: { ...data, deleted_at: null },
      }),
    ])

    const row = await attachmentRow(alone.id)
    assert.isNotNull(row.deleted_at)
  })

  test("another user's attachments are untouched by a resurrection", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const aliceNote = await NoteFactory.merge({ userId: alice!.id }).create()
    const bobAttachment = await AttachmentFactory.merge({ userId: bob!.id })
      .merge({ deletedAt: DateTime.fromISO(deletedAt) })
      .create()
    const data = notePayload(aliceNote.id, aliceNote.notebookId)
    await pushAs(client, alice!, [
      mutation({
        entity: 'notes',
        id: aliceNote.id,
        baseRevision: 1,
        data: { ...data, deleted_at: deletedAt },
      }),
    ])

    await pushAs(client, alice!, [
      mutation({
        entity: 'notes',
        id: aliceNote.id,
        baseRevision: 2,
        data: { ...data, deleted_at: null },
      }),
    ])

    const row = await attachmentRow(bobAttachment.id)
    assert.isNotNull(row.deleted_at)
  })
})
