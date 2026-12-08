import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { SyncPullResponse, SyncPushResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import {
  countRows,
  listRevisionsAs,
  mutation,
  noteTagPayload,
  notePayload,
  pullAs,
  pushAs,
  restoreRevisionAs,
  showRevisionAs,
} from '#tests/utils/sync'

async function aliceAndBob() {
  const [alice, bob] = await UserFactory.createMany(2)
  const note = await NoteFactory.merge({ userId: alice!.id, title: 'Alice secret' }).create()
  return { alice: alice!, bob: bob!, note }
}

test.group('Sync isolation between users', (group) => {
  setupHttpGroup(group)

  test("B cannot pull A's entities", async ({ client, assert }) => {
    const { bob } = await aliceAndBob()

    const response = await pullAs(client, bob)

    assert.deepEqual((response.body() as SyncPullResponse).changes, [])
  })

  const foreignWrites: Array<[string, 'upsert' | 'delete', number]> = [
    ['update', 'upsert', 1],
    ['re-create', 'upsert', 0],
    ['delete', 'delete', 1],
  ]

  for (const [label, op, baseRevision] of foreignWrites) {
    test(`B cannot ${label} A's note: rejected as not_found, A's row untouched`, async ({
      client,
      assert,
    }) => {
      const { bob, note } = await aliceAndBob()
      const bobNotebook = await NotebookFactory.merge({ userId: bob.id }).create()

      const response = await pushAs(client, bob, [
        mutation({
          entity: 'notes',
          id: note.id,
          op,
          baseRevision,
          data: notePayload(note.id, bobNotebook.id, { title: 'hacked' }),
        }),
      ])

      response.assertStatus(200)
      assert.containsSubset((response.body() as SyncPushResponse).results[0], {
        status: 'rejected',
        reason: 'not_found',
      })
      assert.notProperty((response.body() as SyncPushResponse).results[0], 'server')
      const row = await db.from('notes').where('id', note.id).first()
      assert.equal(row.title, 'Alice secret')
      assert.equal(row.revision, 1)
      assert.isNull(row.deleted_at)
      assert.equal(row.user_id, note.userId)
    })
  }

  test("B cannot put a note in A's notebook", async ({ client, assert }) => {
    const { bob, note } = await aliceAndBob()
    const noteId = uuidv7()

    const response = await pushAs(client, bob, [
      mutation({ entity: 'notes', id: noteId, data: notePayload(noteId, note.notebookId) }),
    ])

    assert.containsSubset((response.body() as SyncPushResponse).results[0], { reason: 'invalid' })
    assert.equal(await countRows('notes', bob.id), 0)
  })

  test("B cannot tag A's note nor use A's tag", async ({ client, assert }) => {
    const { alice, bob, note } = await aliceAndBob()
    const aliceTag = await TagFactory.merge({ userId: alice.id }).create()
    const bobNote = await NoteFactory.merge({ userId: bob.id }).create()
    const bobTag = await TagFactory.merge({ userId: bob.id }).create()
    const [first, second] = [uuidv7(), uuidv7()]

    const response = await pushAs(client, bob, [
      mutation({ entity: 'note_tags', id: first, data: noteTagPayload(first, note.id, bobTag.id) }),
      mutation({
        entity: 'note_tags',
        id: second,
        data: noteTagPayload(second, bobNote.id, aliceTag.id),
      }),
    ])

    assert.deepEqual(
      (response.body() as SyncPushResponse).results.map(
        (result) => 'reason' in result && result.reason
      ),
      ['invalid', 'invalid']
    )
    assert.equal(await countRows('note_tags', bob.id), 0)
  })

  test('a mutation_id already used by A is processed normally for B', async ({
    client,
    assert,
  }) => {
    const { alice, bob, note } = await aliceAndBob()
    const aliceEdit = mutation({
      entity: 'notes',
      id: note.id,
      baseRevision: 1,
      data: notePayload(note.id, note.notebookId),
    })
    await pushAs(client, alice, [aliceEdit])
    const bobNotebook = await NotebookFactory.merge({ userId: bob.id }).create()
    const bobNoteId = uuidv7()

    const response = await pushAs(client, bob, [
      {
        ...mutation({
          entity: 'notes',
          id: bobNoteId,
          data: notePayload(bobNoteId, bobNotebook.id),
        }),
        mutation_id: aliceEdit.mutation_id,
      },
    ])

    assert.containsSubset((response.body() as SyncPushResponse).results[0], {
      status: 'accepted',
      revision: 1,
    })
    assert.equal(await countRows('notes', bob.id), 1)
  })
})

test.group('Revisions isolation between users', (group) => {
  setupHttpGroup(group)

  test("B cannot list A's revisions", async ({ client }) => {
    const { bob, note } = await aliceAndBob()
    await NoteRevisionFactory.merge({ userId: note.userId, noteId: note.id }).create()

    const response = await listRevisionsAs(client, bob, note.id)

    response.assertStatus(404)
    response.assertBodyContains({ code: 'E_NOTE_NOT_FOUND' })
  })

  test("B cannot read A's revision, on A's note or on their own", async ({ client }) => {
    const { bob, note } = await aliceAndBob()
    const revision = await NoteRevisionFactory.merge({
      userId: note.userId,
      noteId: note.id,
    }).create()
    const bobNote = await NoteFactory.merge({ userId: bob.id }).create()

    const onAliceNote = await showRevisionAs(client, bob, {
      noteId: note.id,
      revisionId: revision.id,
    })
    const onBobNote = await showRevisionAs(client, bob, {
      noteId: bobNote.id,
      revisionId: revision.id,
    })

    onAliceNote.assertStatus(404)
    onAliceNote.assertBodyContains({ code: 'E_NOTE_NOT_FOUND' })
    onBobNote.assertStatus(404)
    onBobNote.assertBodyContains({ code: 'E_NOTE_REVISION_NOT_FOUND' })
  })

  test("B cannot restore A's revision, on A's note or on their own", async ({ client, assert }) => {
    const { bob, note } = await aliceAndBob()
    const revision = await NoteRevisionFactory.merge({
      userId: note.userId,
      noteId: note.id,
    }).create()
    const bobNote = await NoteFactory.merge({ userId: bob.id }).create()

    const onAliceNote = await restoreRevisionAs(client, bob, {
      noteId: note.id,
      revisionId: revision.id,
    })
    const onBobNote = await restoreRevisionAs(client, bob, {
      noteId: bobNote.id,
      revisionId: revision.id,
    })

    onAliceNote.assertStatus(404)
    onBobNote.assertStatus(404)
    onBobNote.assertBodyContains({ code: 'E_NOTE_REVISION_NOT_FOUND' })
    const row = await db.from('notes').where('id', note.id).first()
    assert.equal(row.revision, 1)
  })
})
