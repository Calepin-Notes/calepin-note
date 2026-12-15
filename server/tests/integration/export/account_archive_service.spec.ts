import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { brand } from '@calepin/shared'
import AccountArchiveService from '#services/account_archive_service'
import AttachmentStorage from '#services/attachment_storage'
import { UserFactory } from '#database/factories/user_factory'
import {
  entryText,
  manifestOf,
  readStream,
  seedExportableAccount,
  unzipStream,
} from '#tests/utils/account_export'

const now = new Date(2026, 11, 12, 9, 30)

test.group('AccountArchiveService.open', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('names the archive after the brand and the day', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(AccountArchiveService)

    const archive = await service.open(user, now)
    await readStream(archive.stream)

    assert.equal(archive.fileName, `${brand.slug}-account-2026-12-12.zip`)
  })

  test('streams the Markdown tree, the attachment files and account.json', async ({ assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)
    const service = await app.container.make(AccountArchiveService)

    const archive = await service.open(user, now)
    const entries = await unzipStream(archive.stream)

    const attachmentPath = `attachments/${seeded.attachmentId}/shot.png`
    assert.sameMembers(Object.keys(entries), [
      'notes/',
      'notes/Work/',
      'notes/Work/Plan.md',
      attachmentPath,
      'account.json',
    ])
    assert.include(entryText(entries, 'notes/Work/Plan.md'), 'tags:\n  - "idea"\n')
    assert.deepEqual(Buffer.from(entries[attachmentPath]!), seeded.attachmentBytes)
    const manifest = manifestOf(entries)
    assert.equal(manifest.exported_at, now.toISOString())
    assert.deepEqual(
      manifest.notes.map((note) => [note.id, note.path]),
      [[seeded.noteId, 'notes/Work/Plan.md']]
    )
    assert.deepEqual(
      manifest.attachments.map((attachment) => attachment.path),
      [attachmentPath]
    )
  })

  test('skips a file lost on disk and marks it in account.json', async ({ assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)
    const storage = await app.container.make(AttachmentStorage)
    await storage.remove(user.id, seeded.attachmentId)
    const service = await app.container.make(AccountArchiveService)

    const archive = await service.open(user, now)
    const entries = await unzipStream(archive.stream)

    assert.notProperty(entries, `attachments/${seeded.attachmentId}/shot.png`)
    assert.isNull(manifestOf(entries).attachments[0]!.path)
  })

  test('exports an empty account as the notes folder and account.json', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(AccountArchiveService)

    const archive = await service.open(user, now)
    const entries = await unzipStream(archive.stream)

    assert.sameMembers(Object.keys(entries), ['notes/', 'account.json'])
    assert.equal(manifestOf(entries).profile.email, user.email)
  })

  test('stops without failing when the client goes away', async ({ assert }) => {
    const user = await UserFactory.create()
    await seedExportableAccount(user)
    const service = await app.container.make(AccountArchiveService)
    const archive = await service.open(user, now)

    archive.stream.destroy()
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.isTrue(archive.stream.destroyed)
  })
})
