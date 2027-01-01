import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { activityHistoryDays, type RevisionAuthor } from '@calepin/shared'
import CreateNoteTaskChecksTable from '#database/migrations/1799000000000_create_note_task_checks_table'
import NoteTaskCheck from '#models/note_task_check'
import OwnedRepository from '#services/owned_repository'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { writeHistory } from '#tests/utils/stats'

const now = DateTime.now().startOf('second')
const hoursAgo = (hours: number) => now.minus({ hours })
const agent: RevisionAuthor = { kind: 'token', name: 'Agent token' }

/** Runs the conversion of the migration on the rows of the test. */
async function convertHistory() {
  const client = db.connection()
  await new CreateNoteTaskChecksTable(client, 'conversion', false).convertHistory(client)
}

const checksOf = (user: User) =>
  new OwnedRepository(NoteTaskCheck, user.id).query().orderBy('created_at')

test.group('note_task_checks migration: conversion of the history', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('converts the revisions that checked tasks, under their own id', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, second, , fourth] = await writeHistory(user, [
      { at: hoursAgo(4), body: '- [ ] one\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(3), body: '- [x] one\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(2), body: '- [x] one, reworded\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(1), body: '- [x] one, reworded\n- [x] two\n- [x] three' },
    ])

    await convertHistory()

    const checks = await checksOf(user)
    assert.deepEqual(
      checks.map((check) => [check.id, check.noteId, check.count, check.checkedAt.toMillis()]),
      [
        [second!.id, second!.noteId, 1, hoursAgo(3).toMillis()],
        [fourth!.id, fourth!.noteId, 2, hoursAgo(1).toMillis()],
      ]
    )
    assert.equal(checks[0]!.createdAt.toMillis(), hoursAgo(3).toMillis())
  })

  test('leaves out what an agent checked and what is older than the window', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: now.minus({ days: activityHistoryDays + 2 }), body: '- [ ] a\n- [ ] b' },
      { at: now.minus({ days: activityHistoryDays + 1 }), body: '- [x] a\n- [ ] b' },
      { at: hoursAgo(2), body: '- [x] a\n- [x] b', author: agent },
      { at: hoursAgo(1), body: '- [x] a\n- [x] b\ntext' },
    ])

    await convertHistory()

    assert.lengthOf(await checksOf(user), 0)
  })

  test('goes through a history longer than a batch', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(
      user,
      Array.from({ length: 503 }, (_, index) => ({
        at: hoursAgo(9).plus({ seconds: index }),
        body: '- [x] task\n'.repeat(index),
      }))
    )

    await convertHistory()

    assert.lengthOf(await checksOf(user), 502)
  })
})
