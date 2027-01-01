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
import PlanService from '#services/plan_service'
import { FailingCreateWriter } from '#tests/utils/sync_fakes'
import EntityWriteService from '#services/entity_write_service'
import { mutationFingerprint } from '#helpers/sync_fingerprint'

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
    const notebookId = uuidv7()
    const replayed = mutation({
      entity: 'notebooks',
      id: notebookId,
      data: notebookPayload(notebookId),
    })
    const stored = await SyncMutationFactory.merge({
      userId: user.id,
      mutationId: replayed.mutation_id,
      fingerprint: mutationFingerprint(replayed),
    }).create()
    const service = await app.container.make(SyncPushService)

    const [result] = await service.push(user, [replayed])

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

  test('stores the fingerprint of each mutation with its result', async ({ assert }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const pushed = mutation({
      entity: 'notebooks',
      id: notebookId,
      data: notebookPayload(notebookId),
    })
    const service = await app.container.make(SyncPushService)

    await service.push(user, [pushed])

    const row = await db.from('sync_mutations').where('mutation_id', pushed.mutation_id).first()
    assert.equal(row.fingerprint, mutationFingerprint(pushed))
  })

  test('a known mutation_id with another fingerprint is rejected as invalid', async ({
    assert,
  }) => {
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

    assert.deepEqual(result, {
      mutation_id: stored.mutationId,
      status: 'rejected',
      reason: 'invalid',
    })
    assert.isNull(await db.from('notebooks').where('id', notebookId).first())
    const row = await db.from('sync_mutations').where('mutation_id', stored.mutationId).first()
    assert.equal(row.fingerprint, stored.fingerprint)
    assert.deepEqual(row.result, stored.result)
  })

  test('a database error rolls back that mutation only and rejects it', async ({ assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const [bad, good] = [uuidv7(), uuidv7()]
    app.container.swap(
      EntityWriteService,
      async (resolver) => new FailingCreateWriter(await resolver.make(PlanService), bad)
    )

    try {
      const service = await app.container.make(SyncPushService)

      const results = await service.push(user, [
        mutation({ entity: 'notes', id: bad, data: notePayload(bad, notebook.id) }),
        mutation({ entity: 'notes', id: good, data: notePayload(good, notebook.id) }),
      ])

      assert.deepEqual(
        results.map((result) => result.status),
        ['rejected', 'accepted']
      )
      assert.isNull(await db.from('notes').where('id', bad).first())
      assert.isNull(await db.from('note_revisions').where('note_id', bad).first())
      assert.isNotNull(await db.from('notes').where('id', good).first())
    } finally {
      app.container.restore(EntityWriteService)
    }
  })

  test('an error that is not about the data still fails the push', async ({ assert }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    class BrokenWriter extends EntityWriteService {
      async create(): Promise<never> {
        throw new Error('disk on fire')
      }
    }
    app.container.swap(
      EntityWriteService,
      async (resolver) => new BrokenWriter(await resolver.make(PlanService))
    )

    try {
      const service = await app.container.make(SyncPushService)

      await assert.rejects(
        () =>
          service.push(user, [
            mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) }),
          ]),
        'disk on fire'
      )
    } finally {
      app.container.restore(EntityWriteService)
    }
  })
})
