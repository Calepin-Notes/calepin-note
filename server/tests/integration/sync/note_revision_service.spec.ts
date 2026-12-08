import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import NoteRevisionService from '#services/note_revision_service'
import { NoteNotFoundError, NoteRevisionNotFoundError } from '#exceptions/note_errors'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

test.group('NoteRevisionService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('lists revisions newest first', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await NoteRevisionFactory.merge([
      { userId: user.id, noteId: note.id, revision: 1 },
      { userId: user.id, noteId: note.id, revision: 2 },
    ]).createMany(2)
    const service = await app.container.make(NoteRevisionService)

    const revisions = await service.list(user, note.id)

    assert.deepEqual(
      revisions.map((revision) => revision.revision),
      [2, 1]
    )
  })

  test("another user's note is not found", async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const service = await app.container.make(NoteRevisionService)

    await assert.rejects(() => service.list(bob!, note.id), NoteNotFoundError)
    await assert.rejects(() => service.restore(bob!, note.id, uuidv7()), NoteNotFoundError)
  })

  test('restores a revision as a new one', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 2 }).create()
    const revision = await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id }).create()
    const previousSeq = note.syncSeq
    const service = await app.container.make(NoteRevisionService)

    const restored = await service.restore(user, note.id, revision.id)

    assert.deepEqual(
      [restored.title, restored.body, restored.revision],
      [revision.title, revision.body, 3]
    )
    assert.isAbove(restored.syncSeq, previousSeq)
    assert.lengthOf(await service.list(user, note.id), 2)
  })

  test('a revision of another note is not found', async ({ assert }) => {
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    const revision = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: other!.id,
    }).create()
    const service = await app.container.make(NoteRevisionService)

    await assert.rejects(
      () => service.restore(user, note!.id, revision.id),
      NoteRevisionNotFoundError
    )
  })
})
