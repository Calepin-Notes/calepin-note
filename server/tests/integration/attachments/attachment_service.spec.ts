import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import AttachmentService, { type AttachmentUploadInput } from '#services/attachment_service'
import AttachmentStorage from '#services/attachment_storage'
import EntityWriteService from '#services/entity_write_service'
import {
  AttachmentConflictError,
  AttachmentNotFoundError,
  AttachmentTooLargeError,
  AttachmentUnsupportedTypeError,
  AttachmentChecksumMismatchError,
} from '#exceptions/attachment_errors'
import { imageBytes, sha256Of } from '#tests/utils/attachments'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { maxAttachmentBytes } from '@calepin/shared'

function upload(
  noteId: string,
  overrides: Partial<AttachmentUploadInput> & { bytes?: Buffer } = {}
) {
  const bytes = overrides.bytes ?? imageBytes()
  return {
    id: uuidv7(),
    noteId,
    filename: 'a.png',
    mimeType: 'image/png',
    sha256: sha256Of(bytes),
    stream: Readable.from([bytes]),
    contentLength: bytes.length,
    ...overrides,
  } satisfies AttachmentUploadInput
}

test.group('AttachmentService', (group) => {
  group.each.setup(() => truncateDb())

  test('stores the file on disk under <user>/<id> and the row in the database', async ({
    assert,
  }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)

    const { attachment, created } = await service.store(user, input)

    assert.isTrue(created)
    assert.equal(attachment.sizeBytes, 256)
    assert.isTrue((await storage.read(user.id, input.id))!.equals(imageBytes()))
  })

  test('restores a file that went missing when the same upload is repeated', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = upload(note.id)
    await service.store(user, first)
    await storage.remove(user.id, first.id)

    const { created } = await service.store(user, upload(note.id, { id: first.id }))

    assert.isFalse(created)
    assert.isTrue(await storage.exists(user.id, first.id))
  })

  test('raises the domain errors of the upload rules', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    await service.store(user, upload(note.id, { id }))

    const big = imageBytes('image/png', maxAttachmentBytes + 10)
    const errors = await Promise.all([
      service.store(user, upload(note.id, { bytes: big, contentLength: null })).catch((e) => e),
      service.store(user, upload(note.id, { mimeType: 'text/html' })).catch((e) => e),
      service.store(user, upload(note.id, { sha256: 'f'.repeat(64) })).catch((e) => e),
      service
        .store(user, upload(note.id, { id, bytes: imageBytes('image/png', 99) }))
        .catch((e) => e),
      service.store(user, upload(uuidv7())).catch((e) => e),
    ])

    assert.instanceOf(errors[0], AttachmentTooLargeError)
    assert.instanceOf(errors[1], AttachmentUnsupportedTypeError)
    assert.instanceOf(errors[2], AttachmentChecksumMismatchError)
    assert.instanceOf(errors[3], AttachmentConflictError)
    assert.instanceOf(errors[4], AttachmentNotFoundError)
  })

  test('reads only the attachments of the user', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const input = upload(note.id)
    await service.store(alice!, input)

    const own = await service.read(alice!, input.id)
    const foreign = await service.read(bob!, input.id).catch((e) => e)

    assert.equal(own.bytes.length, 256)
    assert.instanceOf(foreign, AttachmentNotFoundError)
  })

  test('removes the files of a deleted note once the transaction commits', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const writer = await app.container.make(EntityWriteService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const other = await NoteFactory.merge({ userId: user.id }).create()
    const mine = upload(note.id)
    const kept = upload(other.id)
    await service.store(user, mine)
    await service.store(user, kept)

    await writer.transaction(user.id, (trx) => service.softDeleteForNote(trx, user.id, note.id))
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isFalse(await storage.exists(user.id, mine.id))
    assert.isTrue(await storage.exists(user.id, kept.id))
    const rows = await db.from('attachments').select('id', 'deleted_at', 'revision')
    assert.isNotNull(rows.find((row) => row.id === mine.id)!.deleted_at)
    assert.equal(rows.find((row) => row.id === mine.id)!.revision, 2)
    assert.isNull(rows.find((row) => row.id === kept.id)!.deleted_at)
  })

  test('keeps the files when the transaction rolls back', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const writer = await app.container.make(EntityWriteService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)
    await service.store(user, input)

    await writer
      .transaction(user.id, async (trx) => {
        await service.softDeleteForNote(trx, user.id, note.id)
        throw new Error('rollback')
      })
      .catch(() => null)
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isTrue(await storage.exists(user.id, input.id))
  })

  test('deletes every row and file of a user, and only theirs', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const [alice, bob] = await UserFactory.createMany(2)
    const aliceNote = await NoteFactory.merge({ userId: alice!.id }).create()
    const bobNote = await NoteFactory.merge({ userId: bob!.id }).create()
    const a = upload(aliceNote.id)
    const b = upload(bobNote.id)
    await service.store(alice!, a)
    await service.store(bob!, b)

    await service.deleteAllForUser(alice!.id)

    assert.isFalse(await storage.exists(alice!.id, a.id))
    assert.isTrue(await storage.exists(bob!.id, b.id))
    const rows = await db.from('attachments').select('user_id')
    assert.deepEqual(
      rows.map((row) => row.user_id),
      [bob!.id]
    )
  })

  test('deleting a user removes the rows by cascade', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await service.store(user, upload(note.id))

    await db.from('users').where('id', user.id).delete()

    assert.lengthOf(await db.from('attachments'), 0)
  })
})

test.group('AttachmentStorage', () => {
  test('reads nothing for a file that does not exist', async ({ assert }) => {
    const storage = await app.container.make(AttachmentStorage)

    assert.isNull(await storage.read(uuidv7(), uuidv7()))
    await storage.remove(uuidv7(), uuidv7())
  })

  test('writes under the configured directory', async ({ assert }) => {
    const storage = await app.container.make(AttachmentStorage)
    const [userId, id] = [uuidv7(), uuidv7()]

    await storage.write(userId, id, Buffer.from('x'))

    assert.isTrue(storage.root.includes('calepin-attachments-'))
    assert.equal((await storage.read(userId, id))!.toString(), 'x')
    await storage.removeUser(userId)
    assert.isFalse(await storage.exists(userId, id))
  })
})
