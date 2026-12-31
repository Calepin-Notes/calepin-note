import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  expectedUserHeader,
  type SyncMutation,
  type SyncPushResponse,
  type TaskChecksResponse,
} from '@calepin/shared'
import type { ApiClient } from '@japa/api-client'
import type Note from '#models/note'
import type User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { countRows, mutation, notePayload, pushAs, restoreRevisionAs } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

const daysAgo = (days: number) => DateTime.utc().minus({ days }).startOf('second').toISO()!

async function userWithNote(body = '- [ ] a\n- [ ] b') {
  const user = await UserFactory.create()
  const note = await NoteFactory.merge({ userId: user.id, body }).create()
  return { user, note }
}

/** An edit of the note's body, with whatever the client says it checked. */
function edit(note: Note, body: string, taskChecks?: unknown): SyncMutation {
  const push = mutation({
    entity: 'notes',
    id: note.id,
    data: notePayload(note.id, note.notebookId, { body }),
    baseRevision: note.revision,
  })
  return taskChecks === undefined ? push : ({ ...push, task_checks: taskChecks } as SyncMutation)
}

async function statsOf(client: ApiClient, user: User) {
  const response = await client
    .get('/api/stats/task-checks')
    .loginAs(user)
    .header(expectedUserHeader, user.id)
  return (response.body() as TaskChecksResponse).checks
}

test.group('Sync push: tasks checked', (group) => {
  setupHttpGroup(group)

  test('one push gives each task the day it was checked on the device', async ({
    client,
    assert,
  }) => {
    const { user, note } = await userWithNote()
    const checks = [
      { at: daysAgo(4), count: 1 },
      { at: daysAgo(2), count: 1 },
    ]

    const response = await pushAs(client, user, [edit(note, '- [x] a\n- [x] b', checks)])

    assert.equal((response.body() as SyncPushResponse).results[0]!.status, 'accepted')
    const stats = await statsOf(client, user)
    assert.deepEqual(
      stats.map(({ note_id, at, count }) => ({ note_id, at, count })),
      checks.map((check) => ({ note_id: note.id, ...check }))
    )
  })

  test('a client that sends no checks keeps working, dated at the push', async ({
    client,
    assert,
  }) => {
    const { user, note } = await userWithNote()

    await pushAs(client, user, [edit(note, '- [x] a\n- [ ] b')])

    const [check] = await statsOf(client, user)
    assert.equal(check!.count, 1)
    assert.isBelow(Math.abs(Date.now() - Date.parse(check!.at)), 60_000)
  })

  test('a malformed value never refuses the note ({$self})')
    .with(['text', 12, {}, [{ at: 'yesterday', count: 1 }], [{ count: -1 }], null])
    .run(async ({ client, assert }, value) => {
      const { user, note } = await userWithNote()

      const response = await pushAs(client, user, [edit(note, '- [x] a\n- [ ] b', value)])

      response.assertStatus(200)
      assert.equal((response.body() as SyncPushResponse).results[0]!.status, 'accepted')
      assert.lengthOf(await statsOf(client, user), 1)
    })

  test('a device whose clock is wrong has its checks dated at the push', async ({
    client,
    assert,
  }) => {
    const { user, note } = await userWithNote()
    const checks = [{ at: DateTime.utc().plus({ years: 2 }).toISO()!, count: 1 }]

    await pushAs(client, user, [edit(note, '- [x] a\n- [ ] b', checks)])

    const [check] = await statsOf(client, user)
    assert.isAtMost(Date.parse(check!.at), Date.now())
  })

  test('a replayed push counts its checks once', async ({ client, assert }) => {
    const { user, note } = await userWithNote()
    const push = edit(note, '- [x] a\n- [ ] b', [{ at: daysAgo(1), count: 1 }])

    await pushAs(client, user, [push])
    const replay = await pushAs(client, user, [push])

    assert.equal((replay.body() as SyncPushResponse).results[0]!.status, 'accepted')
    assert.lengthOf(await statsOf(client, user), 1)
  })

  test('a push in conflict stores no check', async ({ client, assert }) => {
    const { user, note } = await userWithNote()
    const push = edit(note, '- [x] a\n- [ ] b', [{ at: daysAgo(1), count: 1 }])

    const response = await pushAs(client, user, [{ ...push, base_revision: note.revision + 1 }])

    assert.equal((response.body() as SyncPushResponse).results[0]!.status, 'conflict')
    assert.equal(await countRows('note_task_checks', user.id), 0)
  })

  test("a push on another user's note stores no check for anyone", async ({ client, assert }) => {
    const { user: alice, note } = await userWithNote()
    const bob = await UserFactory.create()

    const response = await pushAs(client, bob, [
      edit(note, '- [x] a\n- [x] b', [{ at: daysAgo(1), count: 2 }]),
    ])

    assert.include((response.body() as SyncPushResponse).results[0], {
      status: 'rejected',
      reason: 'not_found',
    })
    assert.equal(await countRows('note_task_checks', alice.id), 0)
    assert.equal(await countRows('note_task_checks', bob.id), 0)
  })

  test('restoring a revision with checked tasks counts nothing', async ({ client, assert }) => {
    const { user, note } = await userWithNote()
    const revision = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: note.id,
      body: '- [x] a\n- [x] b',
    }).create()

    const response = await restoreRevisionAs(client, user, {
      noteId: note.id,
      revisionId: revision.id,
    })

    response.assertStatus(200)
    assert.deepEqual(await statsOf(client, user), [])
  })
})
