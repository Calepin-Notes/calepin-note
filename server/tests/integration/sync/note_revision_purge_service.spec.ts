import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { maxNoteRevisions } from '@calepin/shared'
import RevisionsPurgeExcess from '#commands/revisions_purge_excess'
import { historyGraceDays } from '#constants/plans'
import type User from '#models/user'
import EntityWriteService from '#services/entity_write_service'
import NoteRevisionPurgeService from '#services/note_revision_purge_service'
import NoteRevisionService from '#services/note_revision_service'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { UserFactory } from '#database/factories/user_factory'
import { truncateDb } from '#tests/utils/db'

const extra = 3

/** An account whose paid plan ended that many days ago (never when null). */
function paidAccount(endedSince: number | null) {
  const planExpiresAt = endedSince === null ? null : DateTime.now().minus({ days: endedSince })
  return UserFactory.merge({ plan: 'pro', planExpiresAt }).create()
}

/** A note with `extra` revisions more than the free plan keeps, numbered from 1. */
async function noteWithLongHistory(user: User) {
  const total = maxNoteRevisions + extra
  const note = await NoteFactory.merge({ userId: user.id, revision: total }).create()
  const rows = Array.from({ length: total }, (_, index) => ({
    userId: user.id,
    noteId: note.id,
    revision: index + 1,
  }))
  await NoteRevisionFactory.merge(rows).createMany(total)
  return note
}

async function revisionsOf(noteId: string): Promise<number[]> {
  const rows = await db.from('note_revisions').where('note_id', noteId).orderBy('revision')
  return rows.map((row) => row.revision)
}

test.group('NoteRevisionPurgeService', (group) => {
  group.each.setup(() => truncateDb())

  test('keeps the latest revisions of each note once the grace is over', async ({ assert }) => {
    const user = await paidAccount(historyGraceDays + 1)
    const notes = [await noteWithLongHistory(user), await noteWithLongHistory(user)]
    const service = await app.container.make(NoteRevisionPurgeService)

    const outcome = await service.purgeExcess()

    assert.deepEqual(outcome, { deleted: 2 * extra, failed: 0 })
    for (const note of notes) {
      const kept = await revisionsOf(note.id)
      assert.lengthOf(kept, maxNoteRevisions)
      assert.equal(kept[0], extra + 1)
    }
    assert.deepEqual(await service.purgeExcess(), { deleted: 0, failed: 0 })
  })

  test('leaves the history of running plans and of those ended lately', async ({ assert }) => {
    const users = [
      await paidAccount(null),
      await paidAccount(-10),
      await paidAccount(historyGraceDays - 1),
    ]
    const notes = await Promise.all(users.map((user) => noteWithLongHistory(user)))
    const service = await app.container.make(NoteRevisionPurgeService)

    assert.deepEqual(await service.purgeExcess(), { deleted: 0, failed: 0 })

    const revisions = await app.container.make(NoteRevisionService)
    for (const [index, note] of notes.entries()) {
      assert.lengthOf(await revisions.list(users[index]!, note.id), maxNoteRevisions + extra)
    }
  })

  test('goes on with the other accounts when one fails', async ({ assert, cleanup }) => {
    const broken = await paidAccount(historyGraceDays + 1)
    const other = await paidAccount(historyGraceDays + 1)
    const [kept, trimmed] = [await noteWithLongHistory(broken), await noteWithLongHistory(other)]
    const writer = await app.container.make(EntityWriteService)
    const transaction = writer.transaction.bind(writer)
    writer.transaction = (async (userId: string, work: never) => {
      if (userId === broken.id) throw new Error('database unavailable')
      return transaction(userId, work)
    }) as typeof writer.transaction
    app.container.swap(EntityWriteService, () => writer)
    cleanup(() => app.container.restore(EntityWriteService))
    const service = await app.container.make(NoteRevisionPurgeService)

    const outcome = await service.purgeExcess()

    assert.deepEqual(outcome, { deleted: extra, failed: 1 })
    assert.lengthOf(await revisionsOf(kept.id), maxNoteRevisions + extra)
    assert.lengthOf(await revisionsOf(trimmed.id), maxNoteRevisions)
  })
})

test.group('revisions:purge-excess command', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('says how many revisions it deleted', async ({ assert }) => {
    const note = await noteWithLongHistory(await paidAccount(historyGraceDays + 1))
    const command = await ace.create(RevisionsPurgeExcess, [])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Deleted 3 revision/)
    assert.lengthOf(await revisionsOf(note.id), maxNoteRevisions)
  })

  test('fails when an account could not be trimmed', async ({ cleanup }) => {
    app.container.swap(
      NoteRevisionPurgeService,
      () =>
        ({
          purgeExcess: async () => ({ deleted: 0, failed: 1 }),
        }) as unknown as NoteRevisionPurgeService
    )
    cleanup(() => app.container.restore(NoteRevisionPurgeService))
    const command = await ace.create(RevisionsPurgeExcess, [])

    await command.exec()

    command.assertFailed()
  })
})
