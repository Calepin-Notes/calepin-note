import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import AccountExportService from '#services/account_export_service'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { seedExportableAccount } from '#tests/utils/account_export'

test.group('AccountExportService.collect', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('reads every part of the account', async ({ assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)
    const service = await app.container.make(AccountExportService)

    const source = await service.collect(user)

    assert.equal(source.user.id, user.id)
    assert.lengthOf(source.notebooks, 1)
    assert.sameMembers(
      source.notes.map((note) => note.id),
      [seeded.noteId, seeded.trashedNoteId]
    )
    assert.lengthOf(source.tags, 1)
    assert.lengthOf(source.noteTags, 1)
    assert.lengthOf(source.templates, 1)
    assert.lengthOf(source.assistantPrompts, 1)
    assert.lengthOf(source.attachments, 2)
    assert.lengthOf(source.revisions, 1)
    assert.lengthOf(source.sharedNotes, 1)
    assert.deepEqual(
      source.accessTokens.map((token) => token.name),
      [seeded.tokenName]
    )
    assert.lengthOf(source.agentActivity, 1)
  })

  test('never reads the rows of another account', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await seedExportableAccount(alice!)
    const service = await app.container.make(AccountExportService)

    const source = await service.collect(bob!)

    assert.deepEqual(
      [
        source.notebooks,
        source.notes,
        source.tags,
        source.noteTags,
        source.templates,
        source.assistantPrompts,
        source.attachments,
        source.revisions,
        source.sharedNotes,
        source.accessTokens,
        source.agentActivity,
      ].map((rows) => rows.length),
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    )
  })

  test('leaves out soft-deleted rows', async ({ assert }) => {
    const user = await UserFactory.create()
    await NoteFactory.merge({ userId: user.id }).apply('deleted').create()
    const service = await app.container.make(AccountExportService)

    const source = await service.collect(user)

    assert.deepEqual(source.notes, [])
  })

  test('orders the history of a note from its first revision', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id, revision: 2 }).create()
    await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id, revision: 1 }).create()
    const service = await app.container.make(AccountExportService)

    const source = await service.collect(user)

    assert.deepEqual(
      source.revisions.map((revision) => revision.revision),
      [1, 2]
    )
  })
})
