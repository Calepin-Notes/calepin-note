import { test } from '@japa/runner'
import { rm, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import Attachment from '#models/attachment'
import OwnedRepository from '#services/owned_repository'
import AttachmentPurgeService from '#services/attachment_purge_service'
import AttachmentStorage from '#services/attachment_storage'
import AttachmentsPurgeUnused from '#commands/attachments_purge_unused'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { UserFactory } from '#database/factories/user_factory'
import { truncateDb } from '#tests/utils/db'
import { unusedAttachmentRetentionDays as days } from '#constants/attachments'

const now = DateTime.fromISO('2026-12-24T04:00:00.000Z')
const long = now.minus({ days: days + 1 })

async function setUp(body = 'No image') {
  const user = await UserFactory.create()
  const note = await NoteFactory.merge({ userId: user.id, body }).create()
  return { user, note }
}

/** An attachment with its file, unreferenced since `since`. */
async function storedAttachment(
  owner: { userId: string; noteId: string },
  overrides: { id?: string; unreferencedSince?: DateTime | null; deletedAt?: DateTime | null } = {}
) {
  const attachment = await AttachmentFactory.merge({ ...owner, ...overrides }).create()
  await new AttachmentStorage().write(owner.userId, attachment.id, Buffer.from('x'))
  return attachment
}

async function purge() {
  const service = await app.container.make(AttachmentPurgeService)
  return service.purgeUnused(days, now)
}

const reload = (attachment: { userId: string; id: string }) =>
  new OwnedRepository(Attachment, attachment.userId).findOrFail(attachment.id)

const exists = (userId: string, id: string) => new AttachmentStorage().exists(userId, id)

function cleanStorage() {
  const { root } = new AttachmentStorage()
  return rm(root, { recursive: true, force: true })
}

test.group('AttachmentPurgeService references', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => cleanStorage())

  test('dates a newly unreferenced attachment without deleting nor syncing it', async ({
    assert,
  }) => {
    const { user, note } = await setUp()
    const attachment = await storedAttachment({ userId: user.id, noteId: note.id })

    const outcome = await purge()

    assert.deepEqual(outcome, { deleted: 0, files: 0, failed: 0 })
    const row = await reload(attachment)
    assert.equal(row.unreferencedSince?.toMillis(), now.toMillis())
    assert.isNull(row.deletedAt)
    assert.equal(row.revision, attachment.revision)
    assert.equal(row.syncSeq, attachment.syncSeq)
  })

  test('deletes an attachment unreferenced for the whole window, as a synced tombstone', async ({
    assert,
  }) => {
    const { user, note } = await setUp()
    const attachment = await storedAttachment(
      { userId: user.id, noteId: note.id },
      { unreferencedSince: long }
    )

    const outcome = await purge()

    assert.equal(outcome.deleted, 1)
    const row = await reload(attachment)
    assert.equal(row.deletedAt?.toMillis(), now.toMillis())
    assert.isAbove(row.syncSeq, attachment.syncSeq)
    assert.isTrue(await exists(user.id, attachment.id))
  })

  test('keeps an attachment unreferenced for less than the window', async ({ assert }) => {
    const { user, note } = await setUp()
    const attachment = await storedAttachment(
      { userId: user.id, noteId: note.id },
      { unreferencedSince: now.minus({ days: days - 1 }) }
    )

    await purge()

    const row = await reload(attachment)
    assert.isNull(row.deletedAt)
  })

  test('starts again from zero when the attachment is referenced again', async ({ assert }) => {
    const id = uuidv7()
    const { user, note } = await setUp(`![x](attachment:${id.toUpperCase()})`)
    await storedAttachment({ userId: user.id, noteId: note.id }, { id, unreferencedSince: long })

    await purge()

    const row = await reload({ userId: user.id, id })
    assert.isNull(row.deletedAt)
    assert.isNull(row.unreferencedSince)
  })

  test('counts a mention in another note, in the trash, in the history and in a template', async ({
    assert,
  }) => {
    const { user, note } = await setUp()
    const owner = { userId: user.id, noteId: note.id }
    const ids: string[] = []
    for (let index = 0; index < 4; index++) {
      const { id } = await storedAttachment(owner, { unreferencedSince: long })
      ids.push(id)
    }
    const mention = (index: number) => `![](attachment:${ids[index]})`
    await NoteFactory.merge({ userId: user.id, body: mention(0) }).create()
    await NoteFactory.merge({ userId: user.id, body: mention(1), trashedAt: now }).create()
    await NoteRevisionFactory.merge({ ...owner, body: mention(2) }).create()
    await TemplateFactory.merge({ userId: user.id, body: mention(3) }).create()

    const outcome = await purge()

    assert.equal(outcome.deleted, 0)
  })

  test("does not count a mention in another user's note", async ({ assert }) => {
    const { user, note } = await setUp()
    const attachment = await storedAttachment(
      { userId: user.id, noteId: note.id },
      { unreferencedSince: long }
    )
    const other = await UserFactory.create()
    await NoteFactory.merge({
      userId: other.id,
      body: `![](attachment:${attachment.id})`,
    }).create()

    const outcome = await purge()

    assert.equal(outcome.deleted, 1)
  })
})

test.group('AttachmentPurgeService files', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => cleanStorage())

  test('removes the file of an attachment deleted before the window only', async ({ assert }) => {
    const { user, note } = await setUp()
    const owner = { userId: user.id, noteId: note.id }
    const old = await storedAttachment(owner, { deletedAt: long })
    const recent = await storedAttachment(owner, { deletedAt: now.minus({ days: 1 }) })

    const outcome = await purge()

    assert.equal(outcome.files, 1)
    assert.isFalse(await exists(user.id, old.id))
    assert.isTrue(await exists(user.id, recent.id))
  })

  test('removes files no row knows once a day old, temporary ones included', async ({ assert }) => {
    const { user } = await setUp()
    const storage = new AttachmentStorage()
    const [stray, fresh] = [uuidv7(), uuidv7()]
    const temporary = `.${uuidv7()}.${uuidv7()}.tmp`
    await storage.write(user.id, stray, Buffer.from('x'))
    await storage.write(user.id, fresh, Buffer.from('x'))
    await writeFile(join(storage.root, user.id, temporary), 'x')
    const twoDaysAgo = now.minus({ days: 2 }).toJSDate()
    for (const name of [stray, temporary]) {
      await utimes(join(storage.root, user.id, name), twoDaysAgo, twoDaysAgo)
    }
    await utimes(join(storage.root, user.id, fresh), now.toJSDate(), now.toJSDate())

    const outcome = await purge()

    assert.equal(outcome.files, 2)
    const left = await storage.list(user.id)
    assert.deepEqual(
      left.map((file) => file.name),
      [fresh]
    )
  })

  test('goes on with the other accounts when one fails', async ({ assert, cleanup }) => {
    const [first, second] = [await setUp(), await setUp()]
    for (const { user, note } of [first, second]) {
      await storedAttachment({ userId: user.id, noteId: note.id }, { deletedAt: long })
    }
    class FailingStorage extends AttachmentStorage {
      async removeFile(userId: string, name: string) {
        if (userId === first.user.id) throw new Error('disk error')
        return super.removeFile(userId, name)
      }
    }
    app.container.swap(AttachmentStorage, () => new FailingStorage())
    cleanup(() => app.container.restore(AttachmentStorage))

    assert.deepEqual(await purge(), { deleted: 0, files: 1, failed: 1 })
  })
})

test.group('attachments:purge-unused command', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => cleanStorage())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('deletes with the window given by --days', async ({ assert }) => {
    const { user, note } = await setUp()
    const attachment = await storedAttachment(
      { userId: user.id, noteId: note.id },
      { unreferencedSince: DateTime.now().minus({ days: 8 }) }
    )
    const command = await ace.create(AttachmentsPurgeUnused, ['--days=7'])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Deleted 1 unused attachment/)
    const row = await reload(attachment)
    assert.isNotNull(row.deletedAt)
  })

  test('refuses a window under one day', async () => {
    const command = await ace.create(AttachmentsPurgeUnused, ['--days=0'])

    await command.exec()

    command.assertFailed()
  })
})
