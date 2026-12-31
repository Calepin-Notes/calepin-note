import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type { SyncMutationResult } from '@calepin/shared'
import EntityWriteService from '#services/entity_write_service'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import PlanService from '#services/plan_service'
import { FailingCreateWriter } from '#tests/utils/sync_fakes'
import {
  countRows,
  mutation,
  noteTagPayload,
  notePayload,
  notebookPayload,
  pushAs,
  tagPayload,
} from '#tests/utils/sync'

interface PushBody {
  results: SyncMutationResult[]
}

test.group('Sync push: poison mutations never block the queue', (group) => {
  setupHttpGroup(group)

  const poisonCases: Array<[string, Record<string, unknown>]> = [
    ['a NUL character in the body', { body: 'before\u0000after' }],
    ['a NUL character in the title', { title: '\u0000' }],
    ['a created_at in year 0', { created_at: '0000-06-01T00:00:00.000Z' }],
    ['an updated_at in year 0 once in UTC', { updated_at: '0001-01-01T00:30:00+01:00' }],
    ['a trashed_at after year 9999 in UTC', { trashed_at: '9999-12-31T23:30:00-01:00' }],
  ]

  for (const [label, overrides] of poisonCases) {
    test(`a note with ${label} is rejected as invalid and later mutations apply`, async ({
      client,
      assert,
    }) => {
      const user = await UserFactory.create()
      const notebook = await NotebookFactory.merge({ userId: user.id }).create()
      const [bad, good] = [uuidv7(), uuidv7()]

      const response = await pushAs(client, user, [
        mutation({ entity: 'notes', id: bad, data: notePayload(bad, notebook.id, overrides) }),
        mutation({ entity: 'notes', id: good, data: notePayload(good, notebook.id) }),
      ])

      response.assertStatus(200)
      const [rejected, accepted] = (response.body() as PushBody).results
      assert.deepEqual(rejected, {
        mutation_id: rejected!.mutation_id,
        status: 'rejected',
        reason: 'invalid',
      })
      assert.equal(accepted!.status, 'accepted')
      assert.isNull(await db.from('notes').where('id', bad).first())
      assert.isNotNull(await db.from('notes').where('id', good).first())
    })
  }

  test('a NUL character in a notebook or tag name is rejected as invalid', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const [notebookId, tagId] = [uuidv7(), uuidv7()]

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notebooks',
        id: notebookId,
        data: notebookPayload(notebookId, { name: 'a\u0000b' }),
      }),
      mutation({ entity: 'tags', id: tagId, data: tagPayload(tagId, { name: 'x\u0000' }) }),
    ])

    response.assertStatus(200)
    assert.deepEqual(
      (response.body() as PushBody).results.map((result) => result.status),
      ['rejected', 'rejected']
    )
  })

  test('a write refused by PostgreSQL is rejected as invalid, rolled back and stored', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const [bad, good] = [uuidv7(), uuidv7()]
    app.container.swap(
      EntityWriteService,
      async (resolver) => new FailingCreateWriter(await resolver.make(PlanService), bad)
    )

    try {
      const response = await pushAs(client, user, [
        mutation({ entity: 'notes', id: bad, data: notePayload(bad, notebook.id) }),
        mutation({ entity: 'notes', id: good, data: notePayload(good, notebook.id) }),
      ])

      response.assertStatus(200)
      const [rejected, accepted] = (response.body() as PushBody).results
      assert.containsSubset(rejected, { status: 'rejected', reason: 'invalid' })
      assert.equal(accepted!.status, 'accepted')
      assert.isNull(await db.from('notes').where('id', bad).first())
      assert.equal(await countRows('note_revisions', user.id), 1)
      const stored = await db
        .from('sync_mutations')
        .where('mutation_id', rejected!.mutation_id)
        .first()
      assert.containsSubset(stored.result, { status: 'rejected', reason: 'invalid' })
    } finally {
      app.container.restore(EntityWriteService)
    }
  })
})

test.group('Sync push: rejections carry the server version', (group) => {
  setupHttpGroup(group)

  test('an invalid update of an existing entity returns its server version', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const parent = await NotebookFactory.merge({ userId: user.id, name: 'Parent' }).create()
    const child = await NotebookFactory.merge({ userId: user.id, parentId: parent.id }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notebooks',
        id: parent.id,
        baseRevision: 1,
        data: notebookPayload(parent.id, { parent_id: child.id }),
      }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.containsSubset(result, {
      status: 'rejected',
      reason: 'invalid',
      server: { id: parent.id, name: 'Parent', parent_id: null, revision: 1, user_id: user.id },
    })
  })

  test('an invalid payload on an existing note returns its server version', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, title: 'Kept' }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: notePayload(note.id, note.notebookId, { status: 'archived' }),
      }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.containsSubset(result, {
      status: 'rejected',
      reason: 'invalid',
      server: { id: note.id, title: 'Kept' },
    })
  })

  test('an invalid creation carries no server version', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const noteId = uuidv7()

    const response = await pushAs(client, user, [
      mutation({ entity: 'notes', id: noteId, data: notePayload(noteId, uuidv7()) }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.deepEqual(result, {
      mutation_id: result!.mutation_id,
      status: 'rejected',
      reason: 'invalid',
    })
  })

  test('a not_found rejection never carries a server version', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()

    const response = await pushAs(client, bob!, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: notePayload(note.id, note.notebookId, { status: 'archived' }),
      }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.notProperty(result, 'server')
  })

  test('a duplicate note-tag link returns the existing live link', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const tag = await TagFactory.merge({ userId: user.id }).create()
    const [first, second] = [uuidv7(), uuidv7()]

    const response = await pushAs(client, user, [
      mutation({ entity: 'note_tags', id: first, data: noteTagPayload(first, note.id, tag.id) }),
      mutation({ entity: 'note_tags', id: second, data: noteTagPayload(second, note.id, tag.id) }),
    ])

    const [, result] = (response.body() as PushBody).results
    assert.containsSubset(result, {
      status: 'rejected',
      reason: 'duplicate',
      server: { id: first, note_id: note.id, tag_id: tag.id, deleted_at: null },
    })
  })
})

test.group('Sync push: replay fingerprint', (group) => {
  setupHttpGroup(group)

  test('a known mutation_id carrying another mutation is rejected, nothing overwritten', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const original = mutation({
      entity: 'notes',
      id: note.id,
      baseRevision: 1,
      data: notePayload(note.id, note.notebookId, { title: 'Original' }),
    })
    const first = await pushAs(client, user, [original])
    const storedBefore = await db.from('sync_mutations').where('mutation_id', original.mutation_id)

    const tampered = await pushAs(client, user, [
      { ...original, data: { ...original.data, title: 'Something else' } },
    ])

    const [result] = (tampered.body() as PushBody).results
    assert.containsSubset(result, {
      mutation_id: original.mutation_id,
      status: 'rejected',
      reason: 'invalid',
      server: { id: note.id, title: 'Original', revision: 2 },
    })
    const storedAfter = await db.from('sync_mutations').where('mutation_id', original.mutation_id)
    assert.deepEqual(storedAfter, storedBefore)
    const row = await db.from('notes').where('id', note.id).first()
    assert.deepEqual([row.title, row.revision], ['Original', 2])
    const replay = await pushAs(client, user, [original])
    assert.deepEqual(replay.body(), first.body())
  })

  test('the same mutation with its data keys in another order replays normally', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const original = mutation({
      entity: 'notebooks',
      id: notebookId,
      data: notebookPayload(notebookId),
    })
    const first = await pushAs(client, user, [original])
    const reordered = Object.fromEntries(Object.entries(original.data).reverse())

    const replay = await pushAs(client, user, [{ ...original, data: reordered }])

    assert.deepEqual(replay.body(), first.body())
    assert.equal(await countRows('sync_mutations', user.id), 1)
  })
})
