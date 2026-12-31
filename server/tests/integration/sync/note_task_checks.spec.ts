import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { appRevisionAuthor, type RevisionAuthor } from '@calepin/shared'
import Note from '#models/note'
import NoteTaskCheck from '#models/note_task_check'
import type User from '#models/user'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService, { type EntityWriteInput } from '#services/entity_write_service'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'

const agent: RevisionAuthor = { kind: 'token', name: 'Agent token' }
const threeDaysAgo = DateTime.now().minus({ days: 3 }).startOf('second')

const checksOf = (user: User) => new OwnedRepository(NoteTaskCheck, user.id).query()

/** One accepted change of a note, as a push, a restore or an agent makes it. */
async function change(
  user: User,
  note: Note,
  input: Omit<EntityWriteInput, 'author'> & { author?: RevisionAuthor }
) {
  const writer = await app.container.make(EntityWriteService)
  return writer.transaction(user.id, (trx) =>
    writer.update(new OwnedRepository(Note, user.id, trx), note, {
      author: appRevisionAuthor,
      ...input,
    })
  )
}

test.group('EntityWriteService: tasks checked', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('stores the checks of the device at its dates, received now', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, body: '- [ ] a' }).create()
    const before = Date.now()

    await change(user, note, {
      attributes: { body: '- [x] a' },
      taskChecks: [{ at: threeDaysAgo.toISO()!, count: 1 }],
    })

    const [check, ...others] = await checksOf(user)
    assert.lengthOf(others, 0)
    assert.deepEqual([check!.noteId, check!.count], [note.id, 1])
    assert.equal(check!.checkedAt.toMillis(), threeDaysAgo.toMillis())
    assert.isAtLeast(check!.createdAt.toMillis(), before)
  })

  test('stores nothing when the device says that nothing was checked', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, body: '- [ ] a' }).create()

    await change(user, note, { attributes: { body: '- [x] a' }, taskChecks: [] })

    assert.lengthOf(await checksOf(user), 0)
  })

  test('compares the bodies for a client that sends no checks', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, body: '- [ ] a\n- [ ] b' }).create()

    await change(user, note, { attributes: { body: '- [x] a\n- [x] b' } })

    const [check] = await checksOf(user)
    assert.equal(check!.count, 2)
    assert.equal(check!.checkedAt.toMillis(), check!.createdAt.toMillis())
  })

  test("never counts an agent's checks, neither then nor in the user's next change", async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, body: '- [ ] a' }).create()

    await change(user, note, { attributes: { body: '- [x] a' }, author: agent })
    await change(user, note, { attributes: { body: '- [x] a\ntext' } })

    assert.lengthOf(await checksOf(user), 0)
  })

  test('counts the tasks of a new note only when the device tells about them', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const writer = await app.container.make(EntityWriteService)
    const create = (taskChecks?: EntityWriteInput['taskChecks']) =>
      writer.transaction(user.id, (trx) =>
        writer.create(new OwnedRepository(Note, user.id, trx), {
          attributes: {
            id: uuidv7(),
            notebookId: notebook.id,
            title: 'List',
            body: '- [x] a',
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
          },
          author: appRevisionAuthor,
          taskChecks,
        })
      )

    await create()
    const note = await create([{ at: threeDaysAgo.toISO()!, count: 1 }])

    const checks = await checksOf(user)
    assert.deepEqual(
      checks.map((check) => check.noteId),
      [note.id]
    )
  })
})
