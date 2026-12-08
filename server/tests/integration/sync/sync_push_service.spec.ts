import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import SyncPushService from '#services/sync_push_service'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { SyncMutationFactory } from '#database/factories/sync_mutation_factory'
import { mutation, notePayload, notebookPayload } from '#tests/utils/sync'

test.group('SyncPushService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('answers each mutation in order', async ({ assert }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const noteId = uuidv7()
    const service = await app.container.make(SyncPushService)

    const results = await service.push(user, [
      mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) }),
      mutation({ entity: 'notes', id: noteId, data: notePayload(noteId, notebookId) }),
      mutation({
        entity: 'notes',
        id: noteId,
        baseRevision: 7,
        data: notePayload(noteId, notebookId),
      }),
    ])

    assert.deepEqual(
      results.map((result) => result.status),
      ['accepted', 'accepted', 'conflict']
    )
  })

  test('returns the stored result of a known mutation_id without writing', async ({ assert }) => {
    const user = await UserFactory.create()
    const stored = await SyncMutationFactory.merge({ userId: user.id }).create()
    const notebookId = uuidv7()
    const service = await app.container.make(SyncPushService)

    const [result] = await service.push(user, [
      {
        ...mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) }),
        mutation_id: stored.mutationId,
      },
    ])

    assert.deepEqual(result, stored.result)
    assert.isNull(await db.from('notebooks').where('id', notebookId).first())
  })

  test('stores every result, rejections included', async ({ assert }) => {
    const user = await UserFactory.create()
    const noteId = uuidv7()
    const service = await app.container.make(SyncPushService)
    const pushed = mutation({ entity: 'notes', id: noteId, baseRevision: 3, data: {} })

    const [result] = await service.push(user, [pushed])

    const row = await db
      .from('sync_mutations')
      .where({ user_id: user.id, mutation_id: pushed.mutation_id })
      .first()
    assert.deepEqual(row.result, result)
  })

  test('rejects an id owned by another user as not_found, even when created', async ({
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const bobNotebook = await NotebookFactory.merge({ userId: bob!.id }).create()
    const service = await app.container.make(SyncPushService)

    const [result] = await service.push(bob!, [
      mutation({ entity: 'notes', id: note.id, data: notePayload(note.id, bobNotebook.id) }),
    ])

    assert.deepEqual(result, {
      mutation_id: result!.mutation_id,
      status: 'rejected',
      reason: 'not_found',
    })
  })

  test('a delete of an entity never pushed before stores its tombstone', async ({ assert }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const service = await app.container.make(SyncPushService)

    const [result] = await service.push(user, [
      mutation({
        entity: 'notebooks',
        id: notebookId,
        op: 'delete',
        data: notebookPayload(notebookId),
      }),
    ])

    assert.equal(result?.status, 'accepted')
    const row = await db.from('notebooks').where('id', notebookId).first()
    assert.isNotNull(row.deleted_at)
  })
})
