import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { maxNoteRevisions, appRevisionAuthor } from '@calepin/shared'
import Note from '#models/note'
import Notebook from '#models/notebook'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import PlanService from '#services/plan_service'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

test.group('EntityWriteService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('creates with revision 1, a fresh sync_seq and the repository owner', async ({ assert }) => {
    const user = await UserFactory.create()
    const writer = await app.container.make(EntityWriteService)
    const now = DateTime.now()

    const notebook = await writer.transaction(user.id, (trx) =>
      writer.create(new OwnedRepository(Notebook, user.id, trx), {
        attributes: { id: uuidv7(), name: 'Inbox', createdAt: now, updatedAt: now },
        author: appRevisionAuthor,
      })
    )

    assert.equal(notebook.userId, user.id)
    assert.equal(notebook.revision, 1)
    assert.isAbove(notebook.syncSeq, 0)
  })

  test('an update bumps the revision and takes a larger sync_seq', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 4 }).create()
    const previousSeq = note.syncSeq
    const writer = await app.container.make(EntityWriteService)

    const updated = await writer.transaction(user.id, (trx) =>
      writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { pinned: !note.pinned },
        author: appRevisionAuthor,
      })
    )

    assert.equal(updated.revision, 5)
    assert.isAbove(updated.syncSeq, previousSeq)
  })

  test('writes a history row, with its author, when the body changes', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const writer = await app.container.make(EntityWriteService)

    await writer.transaction(user.id, (trx) =>
      writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { body: 'changed' },
        author: { kind: 'token', name: 'claude-code' },
      })
    )

    const rows = await db.from('note_revisions').where('note_id', note.id)
    assert.lengthOf(rows, 1)
    assert.deepEqual(
      [rows[0].revision, rows[0].body, rows[0].author, rows[0].author_kind],
      [2, 'changed', 'claude-code', 'token']
    )
  })

  test('writes no history row for an unchanged title and body unless forced', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const writer = await app.container.make(EntityWriteService)
    const repository = new OwnedRepository(Note, user.id)

    await writer.transaction(user.id, (trx) =>
      writer.update(repository.withTransaction(trx), note, {
        attributes: { title: note.title, status: 'active' },
        author: appRevisionAuthor,
      })
    )
    await writer.transaction(user.id, (trx) =>
      writer.update(repository.withTransaction(trx), note, {
        attributes: {},
        author: appRevisionAuthor,
        forceHistory: true,
      })
    )

    const rows = await db.from('note_revisions').where('note_id', note.id)
    assert.deepEqual(
      rows.map((row) => row.revision),
      [3]
    )
  })

  test(`keeps the latest ${maxNoteRevisions} history rows`, async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: maxNoteRevisions }).create()
    await NoteRevisionFactory.merge(
      Array.from({ length: maxNoteRevisions }, (_, index) => ({
        userId: user.id,
        noteId: note.id,
        revision: index + 1,
      }))
    ).createMany(maxNoteRevisions)
    const writer = await app.container.make(EntityWriteService)

    await writer.transaction(user.id, (trx) =>
      writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { title: 'newest' },
        author: appRevisionAuthor,
      })
    )

    const revisions = await db.from('note_revisions').where('note_id', note.id).orderBy('revision')
    assert.lengthOf(revisions, maxNoteRevisions)
    assert.equal(revisions[0].revision, 2)
    assert.equal(revisions.at(-1).title, 'newest')
  })

  test('keeps more history rows on the paid plan', async ({ assert }) => {
    const user = await UserFactory.apply('pro').create()
    const note = await NoteFactory.merge({ userId: user.id, revision: maxNoteRevisions }).create()
    await NoteRevisionFactory.merge(
      Array.from({ length: maxNoteRevisions }, (_, index) => ({
        userId: user.id,
        noteId: note.id,
        revision: index + 1,
      }))
    ).createMany(maxNoteRevisions)
    const writer = await app.container.make(EntityWriteService)

    await writer.transaction(user.id, (trx) =>
      writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { title: 'newest' },
        author: appRevisionAuthor,
      })
    )

    const revisions = await db.from('note_revisions').where('note_id', note.id)
    assert.lengthOf(revisions, maxNoteRevisions + 1)
  })

  test('reads the plan of the owner once per transaction, and again in the next one', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    const notes = await NoteFactory.merge({ userId: user.id }).createMany(3)
    const plans = await app.container.make(PlanService)
    const readPlans: string[] = []
    const maxRevisions = plans.maxNoteRevisions.bind(plans)
    plans.maxNoteRevisions = (holder) => {
      readPlans.push(holder.plan)
      return maxRevisions(holder)
    }
    app.container.swap(PlanService, () => plans)
    cleanup(() => app.container.restore(PlanService))
    const writer = await app.container.make(EntityWriteService)
    // Each change in a savepoint, as in a sync push.
    const changeAll = (body: string) =>
      writer.transaction(user.id, async (trx) => {
        for (const note of notes) {
          await trx.transaction((savepoint) =>
            writer.update(new OwnedRepository(Note, user.id, savepoint), note, {
              attributes: { body },
              author: appRevisionAuthor,
            })
          )
        }
      })

    await changeAll('first')
    await db.from('users').where('id', user.id).update({ plan: 'pro' })
    await changeAll('second')

    assert.deepEqual(readPlans, ['free', 'pro'])
  })

  test('holds the per-user advisory lock inside the transaction', async ({ assert }) => {
    const user = await UserFactory.create()
    const writer = await app.container.make(EntityWriteService)

    const locks = await writer.transaction(user.id, async (trx) => {
      const result = await trx.rawQuery(
        `SELECT count(*)::int AS total FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid()`
      )
      return result.rows[0].total as number
    })

    assert.isAtLeast(locks, 1)
  })

  test('pruning the history of a note leaves the other notes alone', async ({ assert }) => {
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({
      userId: user.id,
      revision: maxNoteRevisions,
    }).createMany(2)
    await NoteRevisionFactory.merge(
      [note!, other!].flatMap((owner) =>
        Array.from({ length: maxNoteRevisions }, (_, index) => ({
          userId: user.id,
          noteId: owner.id,
          revision: index + 1,
        }))
      )
    ).createMany(maxNoteRevisions * 2)
    const writer = await app.container.make(EntityWriteService)

    await writer.transaction(user.id, (trx) =>
      writer.update(new OwnedRepository(Note, user.id, trx), note!, {
        attributes: { body: 'one more' },
        author: appRevisionAuthor,
      })
    )

    const counts = await db
      .from('note_revisions')
      .where('user_id', user.id)
      .groupBy('note_id')
      .select('note_id')
      .count('* as total')
    const byNote = Object.fromEntries(counts.map((row) => [row.note_id, Number(row.total)]))
    assert.deepEqual(byNote, { [note!.id]: maxNoteRevisions, [other!.id]: maxNoteRevisions })
    const oldest = await db
      .from('note_revisions')
      .where('note_id', note!.id)
      .min('revision as revision')
    assert.equal(oldest[0].revision, 2)
  })
})
