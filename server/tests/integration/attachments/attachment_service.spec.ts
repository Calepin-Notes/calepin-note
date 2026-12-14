import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import AttachmentService, { type AttachmentUploadInput } from '#services/attachment_service'
import AttachmentStorage from '#services/attachment_storage'
import EntityWriteService from '#services/entity_write_service'
import {
  AttachmentConflictError,
  AttachmentNotFoundError,
  AttachmentQuotaExceededError,
  AttachmentTooLargeError,
  AttachmentUnsupportedTypeError,
  AttachmentChecksumMismatchError,
} from '#exceptions/attachment_errors'
import { imageBytes, sha256Of } from '#tests/utils/attachments'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { maxAttachmentBytes } from '@calepin/shared'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { planCatalogue } from '#constants/plans'
import { usePlanEntitlements } from '#tests/utils/plans'

const freeStorageQuota = planCatalogue.free.storageQuotaBytes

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

  test('answers not found when another user creates the same id at the same time', async ({
    assert,
  }) => {
    const service = await app.container.make(AttachmentService)
    const [alice, bob] = await UserFactory.createMany(2)
    const bobNote = await NoteFactory.merge({ userId: bob!.id }).create()
    const id = uuidv7()
    const aliceTrx = await db.transaction()
    await AttachmentFactory.client(aliceTrx).merge({ id, userId: alice!.id }).create()

    // Bob's check does not see Alice's uncommitted row: his insert waits for
    // her commit, then hits the primary key.
    const bobStore = service.store(bob!, upload(bobNote.id, { id })).catch((error) => error)
    await new Promise((resolve) => setTimeout(resolve, 100))
    await aliceTrx.commit()
    const error = await bobStore

    assert.instanceOf(error, AttachmentNotFoundError)
  })

  test('removes the new file when the surrounding transaction rolls back', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const writer = await app.container.make(EntityWriteService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)

    await writer
      .transaction(user.id, async (trx) => {
        await service.storeWithin(trx, user, input)
        assert.isTrue(await storage.exists(user.id, input.id))
        throw new Error('rollback')
      })
      .catch(() => null)
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isFalse(await storage.exists(user.id, input.id))
    assert.lengthOf(await db.from('attachments'), 0)
  })

  test('keeps the file of a committed upload', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)
    await service.store(user, input)
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isTrue(await storage.exists(user.id, input.id))
  })

  test('does not remove an existing file when a replay rolls back', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const writer = await app.container.make(EntityWriteService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)
    await service.store(user, input)

    await writer
      .transaction(user.id, async (trx) => {
        await service.storeWithin(trx, user, upload(note.id, { id: input.id }))
        throw new Error('rollback')
      })
      .catch(() => null)
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isTrue(await storage.exists(user.id, input.id))
  })

  test('refuses a replay of the id on another note', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const [one, two] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    const input = upload(one!.id)
    await service.store(user, input)

    const error = await service
      .store(user, upload(two!.id, { id: input.id }))
      .catch((e: unknown) => e)

    assert.instanceOf(error, AttachmentConflictError)
  })

  test('refuses a non-finite or negative Content-Length', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const errors = await Promise.all(
      [Number.NaN, Number.POSITIVE_INFINITY, -1].map((contentLength) =>
        service.store(user, upload(note.id, { contentLength })).catch((e: unknown) => e)
      )
    )

    errors.forEach((error) => assert.instanceOf(error, AttachmentTooLargeError))
    assert.lengthOf(await db.from('attachments'), 0)
  })

  test('keeps the quota under concurrent uploads that only fit one by one', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const count = freeStorageQuota / maxAttachmentBytes - 1
    await AttachmentFactory.merge({
      userId: user.id,
      noteId: note.id,
      sizeBytes: maxAttachmentBytes,
    }).createMany(count)
    const big = (fill: number) => imageBytes('image/png', maxAttachmentBytes, fill)

    const results = await Promise.allSettled([
      service.store(user, upload(note.id, { bytes: big(1) })),
      service.store(user, upload(note.id, { bytes: big(2) })),
    ])

    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
    const rejected = results.find((result) => result.status === 'rejected')
    assert.instanceOf((rejected as PromiseRejectedResult).reason, AttachmentQuotaExceededError)
    assert.lengthOf(await db.from('attachments'), count + 1)
  })

  test('reads the storage quota from the account plan', async ({ assert, cleanup }) => {
    cleanup(usePlanEntitlements({ storageQuotaBytes: 1000 }))
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await service.store(user, upload(note.id, { bytes: imageBytes('image/png', 900, 1) }))

    const error = await service
      .store(user, upload(note.id, { bytes: imageBytes('image/png', 200, 2) }))
      .catch((e: unknown) => e)

    assert.instanceOf(error, AttachmentQuotaExceededError)
    assert.lengthOf(await db.from('attachments'), 1)
  })

  test('logs and goes on when the file cannot be removed after a delete', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const storage = await app.container.make(AttachmentStorage)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const input = upload(note.id)
    await service.store(user, input)
    const original = storage.remove.bind(storage)
    storage.remove = async () => {
      throw new Error('disk failure')
    }
    app.container.swap(AttachmentStorage, () => storage)

    try {
      await service.remove(user, input.id)
    } finally {
      storage.remove = original
      app.container.restore(AttachmentStorage)
    }

    const row = await db.from('attachments').where('id', input.id).firstOrFail()
    assert.isNotNull(row.deleted_at)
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

  test('readOfOwner with a note id reads only the attachments of that note', async ({ assert }) => {
    const service = await app.container.make(AttachmentService)
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    const input = upload(note!.id)
    await service.store(user, input)

    const anyNote = await service.readOfOwner(user.id, input.id)
    const sameNote = await service.readOfOwner(user.id, input.id, note!.id)
    const otherNote = await service.readOfOwner(user.id, input.id, other!.id).catch((e) => e)

    assert.equal(anyNote.attachment.id, input.id)
    assert.equal(sameNote.bytes.length, 256)
    assert.instanceOf(otherNote, AttachmentNotFoundError)
  })

  test('tombstones the attachments of a deleted note with its date and keeps the files', async ({
    assert,
  }) => {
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
    const deletedAt = DateTime.fromISO('2026-05-06T07:08:09.000Z')

    await writer.transaction(user.id, (trx) =>
      service.softDeleteForNote(trx, user.id, note.id, deletedAt)
    )

    assert.isTrue(await storage.exists(user.id, mine.id))
    const rows = await db.from('attachments').select('id', 'deleted_at', 'revision')
    const row = rows.find((item) => item.id === mine.id)!
    assert.equal(new Date(row.deleted_at).getTime(), deletedAt.toMillis())
    assert.equal(row.revision, 2)
    assert.isNull(rows.find((item) => item.id === kept.id)!.deleted_at)
  })

  test('restores the attachments tombstoned with the note, not the ones deleted on their own', async ({
    assert,
  }) => {
    const service = await app.container.make(AttachmentService)
    const writer = await app.container.make(EntityWriteService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const withNote = upload(note.id)
    const alone = upload(note.id)
    await service.store(user, withNote)
    await service.store(user, alone)
    await service.remove(user, alone.id)
    const deletedAt = DateTime.fromISO('2026-05-06T07:08:09.000Z')
    await writer.transaction(user.id, (trx) =>
      service.softDeleteForNote(trx, user.id, note.id, deletedAt)
    )

    await writer.transaction(user.id, (trx) =>
      service.restoreForNote(trx, user.id, note.id, deletedAt)
    )

    const rows = await db.from('attachments').select('id', 'deleted_at', 'revision')
    const restored = rows.find((item) => item.id === withNote.id)!
    assert.isNull(restored.deleted_at)
    assert.equal(restored.revision, 3)
    assert.isNotNull(rows.find((item) => item.id === alone.id)!.deleted_at)
  })

  test('restoring leaves another user attachments with the same deletion date alone', async ({
    assert,
  }) => {
    const service = await app.container.make(AttachmentService)
    const writer = await app.container.make(EntityWriteService)
    const [alice, bob] = await UserFactory.createMany(2)
    const aliceNote = await NoteFactory.merge({ userId: alice!.id }).create()
    const deletedAt = DateTime.fromISO('2026-05-06T07:08:09.000Z')
    const foreign = await AttachmentFactory.merge({ userId: bob!.id, deletedAt }).create()

    await writer.transaction(alice!.id, (trx) =>
      service.restoreForNote(trx, alice!.id, aliceNote.id, deletedAt)
    )

    const row = await db.from('attachments').where('id', foreign.id).first()
    assert.isNotNull(row.deleted_at)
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
  test('refuses ids that are not UUIDs', async ({ assert }) => {
    const storage = await app.container.make(AttachmentStorage)

    await assert.rejects(() => storage.write('../etc', uuidv7(), Buffer.from('x')), /UUID/)
    await assert.rejects(() => storage.read(uuidv7(), '../../passwd'), /UUID/)
    await assert.rejects(() => storage.exists(uuidv7(), 'a/b'), /UUID/)
    await assert.rejects(() => storage.remove('x', 'y'), /UUID/)
    await assert.rejects(() => storage.removeUser('..'), /UUID/)
  })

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

  test('removes its temporary file when the final rename fails', async ({ assert }) => {
    const storage = await app.container.make(AttachmentStorage)
    const [userId, id] = [uuidv7(), uuidv7()]
    // A non-empty directory at the destination makes the rename fail.
    const target = join(storage.root, userId, id)
    await mkdir(target, { recursive: true })
    await writeFile(join(target, 'keep'), 'x')

    await assert.rejects(() => storage.write(userId, id, Buffer.from('bytes')))

    const names = await readdir(join(storage.root, userId))
    const leftovers = names.filter((name) => name.endsWith('.tmp'))
    assert.deepEqual(leftovers, [])
    await storage.removeUser(userId)
  })
})
