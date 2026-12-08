import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import { maxNoteRevisions, maxPushMutations, type SyncMutationResult } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import {
  countRows,
  mutation,
  noteTagPayload,
  notePayload,
  notebookPayload,
  pushAs,
  tagPayload,
  templatePayload,
} from '#tests/utils/sync'

interface PushBody {
  results: SyncMutationResult[]
}

test.group('Sync push: creation and updates', (group) => {
  setupHttpGroup(group)

  test('creates entities of every kind, in order', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [notebookId, noteId, tagId, linkId, templateId] = [1, 2, 3, 4, 5].map(() => uuidv7())

    const response = await pushAs(client, user, [
      mutation({ entity: 'notebooks', id: notebookId!, data: notebookPayload(notebookId!) }),
      mutation({ entity: 'notes', id: noteId!, data: notePayload(noteId!, notebookId!) }),
      mutation({ entity: 'tags', id: tagId!, data: tagPayload(tagId!) }),
      mutation({
        entity: 'note_tags',
        id: linkId!,
        data: noteTagPayload(linkId!, noteId!, tagId!),
      }),
      mutation({ entity: 'templates', id: templateId!, data: templatePayload(templateId!) }),
    ])

    response.assertStatus(200)
    const { results } = response.body() as PushBody
    assert.deepEqual(
      results.map((result) => result.status),
      ['accepted', 'accepted', 'accepted', 'accepted', 'accepted']
    )
    const seqs = results.map((result) => (result.status === 'accepted' ? result.sync_seq : 0))
    assert.deepEqual(
      seqs,
      [...seqs].sort((a, b) => a - b)
    )
    assert.isTrue(results.every((result) => result.status === 'accepted' && result.revision === 1))
    const note = await db.from('notes').where('id', noteId!).first()
    assert.equal(note.user_id, user.id)
    assert.equal(note.revision, 1)
  })

  test('keeps the client timestamps and ignores user_id, revision and sync_seq', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const data = notebookPayload(notebookId, {
      created_at: '2026-01-02T03:04:05.000Z',
      updated_at: '2026-01-03T03:04:05.000Z',
      user_id: uuidv7(),
      revision: 42,
      sync_seq: 999_999,
    })

    await pushAs(client, user, [mutation({ entity: 'notebooks', id: notebookId, data })])

    const row = await db.from('notebooks').where('id', notebookId).first()
    assert.equal(row.user_id, user.id)
    assert.equal(row.revision, 1)
    assert.notEqual(row.sync_seq, 999_999)
    assert.equal(new Date(row.created_at).toISOString(), '2026-01-02T03:04:05.000Z')
    assert.equal(new Date(row.updated_at).toISOString(), '2026-01-03T03:04:05.000Z')
  })

  test('accepts the client payload shape: business fields and timestamps only', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const serverOwned = new Set(['id', 'user_id', 'revision', 'sync_seq'])
    const data = Object.fromEntries(
      Object.entries(notebookPayload(notebookId)).filter(([key]) => !serverOwned.has(key))
    )

    const response = await pushAs(client, user, [
      mutation({ entity: 'notebooks', id: notebookId, data }),
    ])

    assert.equal((response.body() as PushBody).results[0]?.status, 'accepted')
    assert.equal(await countRows('notebooks', user.id), 1)
  })

  test('an upsert carrying deleted_at deletes, one with deleted_at null restores', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const data = notePayload(note.id, note.notebookId)

    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: { ...data, deleted_at: '2026-05-06T07:08:09.000Z' },
      }),
    ])
    const deleted = await db.from('notes').where('id', note.id).first()
    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 2,
        data: { ...data, deleted_at: null },
      }),
    ])

    assert.equal(new Date(deleted.deleted_at).toISOString(), '2026-05-06T07:08:09.000Z')
    const restored = await db.from('notes').where('id', note.id).first()
    assert.isNull(restored.deleted_at)
    assert.equal(restored.revision, 3)
  })

  test('stores an empty title and a body with surrounding whitespace untouched', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const noteId = uuidv7()
    const body = '    indented code\n\nlast line  \n'

    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: noteId,
        data: notePayload(noteId, notebook.id, { title: '', body }),
      }),
    ])

    const row = await db.from('notes').where('id', noteId).first()
    assert.equal(row.title, '')
    assert.equal(row.body, body)
  })

  test('accepts an update on the current revision', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 3 }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 3,
        data: notePayload(note.id, note.notebookId, { title: 'Renamed' }),
      }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.equal(result?.status, 'accepted')
    assert.equal(result?.status === 'accepted' && result.revision, 4)
    const row = await db.from('notes').where('id', note.id).first()
    assert.equal(row.title, 'Renamed')
    assert.equal(row.revision, 4)
    assert.isAbove(row.sync_seq, note.syncSeq)
  })

  test('soft-deletes on op delete', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await pushAs(client, user, [
      mutation({ entity: 'notes', id: note.id, op: 'delete', baseRevision: 1, data: {} }),
    ])

    assert.equal((response.body() as PushBody).results[0]?.status, 'accepted')
    const row = await db.from('notes').where('id', note.id).first()
    assert.isNotNull(row.deleted_at)
    assert.equal(row.revision, 2)
  })

  test('records a note revision only when the title or body changes', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const noteId = uuidv7()
    const data = notePayload(noteId, notebook.id)

    await pushAs(client, user, [
      mutation({ entity: 'notes', id: noteId, data }),
      mutation({ entity: 'notes', id: noteId, baseRevision: 1, data: { ...data, pinned: true } }),
      mutation({
        entity: 'notes',
        id: noteId,
        baseRevision: 2,
        data: { ...data, body: 'new body' },
      }),
    ])

    const revisions = await db.from('note_revisions').where('note_id', noteId).orderBy('revision')
    assert.deepEqual(
      revisions.map((row) => [row.revision, row.author]),
      [
        [1, 'user'],
        [3, 'user'],
      ]
    )
  })

  test(`keeps only the latest ${maxNoteRevisions} revisions of a note`, async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const noteId = uuidv7()
    const updates = Array.from({ length: 59 }, (_, index) =>
      mutation({
        entity: 'notes',
        id: noteId,
        baseRevision: index + 1,
        data: notePayload(noteId, notebook.id, { body: `version ${index + 2}` }),
      })
    )

    await pushAs(client, user, [
      mutation({ entity: 'notes', id: noteId, data: notePayload(noteId, notebook.id) }),
      ...updates,
    ])

    const revisions = await db.from('note_revisions').where('note_id', noteId).orderBy('revision')
    assert.lengthOf(revisions, maxNoteRevisions)
    assert.equal(revisions[0].revision, 11)
    assert.equal(revisions.at(-1).revision, 60)
    assert.equal(revisions.at(-1).body, 'version 60')
  })
})

test.group('Sync push: idempotence and resumption', (group) => {
  setupHttpGroup(group)

  test('a push replayed twice answers the same and duplicates nothing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const newId = uuidv7()
    const mutations = [
      mutation({ entity: 'notes', id: newId, data: notePayload(newId, note.notebookId) }),
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: notePayload(note.id, note.notebookId, { title: 'Edited once' }),
      }),
    ]

    const first = await pushAs(client, user, mutations)
    const second = await pushAs(client, user, mutations)

    assert.deepEqual(second.body(), first.body())
    assert.equal(await countRows('notes', user.id), 2)
    const edited = await db.from('notes').where('id', note.id).first()
    assert.equal(edited.revision, 2)
    assert.equal(await countRows('note_revisions', user.id), 2)
    assert.equal(await countRows('sync_mutations', user.id), 2)
  })

  test('replaying a push after a newer change returns the stored answer', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const edit = mutation({
      entity: 'notes',
      id: note.id,
      baseRevision: 1,
      data: notePayload(note.id, note.notebookId, { title: 'First' }),
    })
    const first = await pushAs(client, user, [edit])
    await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 2,
        data: notePayload(note.id, note.notebookId, { title: 'Second' }),
      }),
    ])

    const replay = await pushAs(client, user, [edit])

    assert.deepEqual(replay.body(), first.body())
    const row = await db.from('notes').where('id', note.id).first()
    assert.equal(row.title, 'Second')
    assert.equal(row.revision, 3)
  })

  test('network cut mid-push: re-sending the whole batch gives the right final state', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const [noteA, noteB, noteC] = [uuidv7(), uuidv7(), uuidv7()]
    const batch = [
      mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) }),
      mutation({ entity: 'notes', id: noteA, data: notePayload(noteA, notebookId) }),
      mutation({
        entity: 'notes',
        id: noteA,
        baseRevision: 1,
        data: notePayload(noteA, notebookId, { title: 'A2' }),
      }),
      mutation({ entity: 'notes', id: noteB, data: notePayload(noteB, notebookId) }),
      mutation({ entity: 'notes', id: noteC, data: notePayload(noteC, notebookId) }),
      mutation({ entity: 'notes', id: noteB, op: 'delete', baseRevision: 1, data: {} }),
    ]
    const firstHalf = await pushAs(client, user, batch.slice(0, 3))

    const full = await pushAs(client, user, batch)

    const fullResults = (full.body() as PushBody).results
    assert.deepEqual(fullResults.slice(0, 3), (firstHalf.body() as PushBody).results)
    assert.isTrue(fullResults.every((result) => result.status === 'accepted'))
    const notes = await db.from('notes').where('user_id', user.id).orderBy('id')
    const state = Object.fromEntries(
      notes.map((row) => [row.id, [row.revision, row.deleted_at !== null]])
    )
    assert.deepEqual(state, { [noteA]: [2, false], [noteB]: [2, true], [noteC]: [1, false] })
    const editedA = await db.from('notes').where('id', noteA).first()
    assert.equal(editedA.title, 'A2')
    assert.equal(await countRows('note_revisions', user.id), 4)
  })
})

test.group('Sync push: conflicts', (group) => {
  setupHttpGroup(group)

  test('a stale base revision returns a conflict with the full server version', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 2, title: 'Server' }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 1,
        data: notePayload(note.id, note.notebookId, { title: 'Local' }),
      }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.equal(result?.status, 'conflict')
    const server = result?.status === 'conflict' ? result.server : {}
    assert.containsSubset(server, {
      id: note.id,
      title: 'Server',
      body: note.body,
      revision: 2,
      sync_seq: note.syncSeq,
      notebook_id: note.notebookId,
      user_id: user.id,
      deleted_at: null,
    })
    const row = await db.from('notes').where('id', note.id).first()
    assert.equal(row.title, 'Server')
    assert.equal(row.revision, 2)
  })

  test('delete against a newer modification: conflict, the note stays', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 2 }).create()

    const response = await pushAs(client, user, [
      mutation({ entity: 'notes', id: note.id, op: 'delete', baseRevision: 1, data: {} }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.equal(result?.status, 'conflict')
    assert.isNull(result?.status === 'conflict' && result.server.deleted_at)
    const row = await db.from('notes').where('id', note.id).first()
    assert.isNull(row.deleted_at)
  })

  test('modification against a newer delete: conflict, then the resent version restores it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 2 }).apply('deleted').create()
    const local = notePayload(note.id, note.notebookId, { title: 'Kept locally' })

    const conflict = await pushAs(client, user, [
      mutation({ entity: 'notes', id: note.id, baseRevision: 1, data: local }),
    ])
    const resent = await pushAs(client, user, [
      mutation({ entity: 'notes', id: note.id, baseRevision: 2, data: local }),
    ])

    const [conflictResult] = (conflict.body() as PushBody).results
    assert.equal(conflictResult?.status, 'conflict')
    assert.isString(conflictResult?.status === 'conflict' && conflictResult.server.deleted_at)
    assert.equal((resent.body() as PushBody).results[0]?.status, 'accepted')
    const row = await db.from('notes').where('id', note.id).first()
    assert.isNull(row.deleted_at)
    assert.equal(row.title, 'Kept locally')
    assert.equal(row.revision, 3)
  })

  test('creating an id that already exists returns a conflict', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: note.id,
        baseRevision: 0,
        data: notePayload(note.id, note.notebookId),
      }),
    ])

    assert.equal((response.body() as PushBody).results[0]?.status, 'conflict')
  })
})

test.group('Sync push: rejections', (group) => {
  setupHttpGroup(group)

  test('an unknown entity with a base revision is rejected as not_found', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const noteId = uuidv7()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notes',
        id: noteId,
        baseRevision: 4,
        data: notePayload(noteId, notebook.id),
      }),
    ])

    assert.containsSubset((response.body() as PushBody).results[0], {
      status: 'rejected',
      reason: 'not_found',
    })
    assert.equal(await countRows('notes', user.id), 0)
  })

  test('a duplicate tag name is rejected with the existing tag', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const existing = await TagFactory.merge({ userId: user.id, name: 'Work' }).create()
    const tagId = uuidv7()

    const response = await pushAs(client, user, [
      mutation({ entity: 'tags', id: tagId, data: tagPayload(tagId, { name: 'wORK' }) }),
    ])

    const [result] = (response.body() as PushBody).results
    assert.containsSubset(result, { status: 'rejected', reason: 'duplicate' })
    assert.containsSubset(result?.status === 'rejected' ? result.server : {}, {
      id: existing.id,
      name: 'Work',
    })
    assert.equal(await countRows('tags', user.id), 1)
  })

  test('the name of a deleted tag can be reused', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await TagFactory.merge({ userId: user.id, name: 'Work' }).apply('deleted').create()
    const tagId = uuidv7()

    const response = await pushAs(client, user, [
      mutation({ entity: 'tags', id: tagId, data: tagPayload(tagId, { name: 'Work' }) }),
    ])

    assert.equal((response.body() as PushBody).results[0]?.status, 'accepted')
  })

  test('a duplicate note-tag link is rejected with the existing link', async ({
    client,
    assert,
  }) => {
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
      server: { id: first },
    })
  })

  const invalidCases: Array<[string, (notebookId: string) => Record<string, unknown>]> = [
    ['an unknown field', (notebookId) => ({ owner: 'me', notebook_id: notebookId })],
    ['an unknown status', (notebookId) => ({ status: 'archived', notebook_id: notebookId })],
    ['a missing notebook', () => ({ notebook_id: uuidv7() })],
    ['a non-uuid notebook', () => ({ notebook_id: 'inbox' })],
    ['a malformed date', (notebookId) => ({ notebook_id: notebookId, trashed_at: 'yesterday' })],
    ['a null title', (notebookId) => ({ notebook_id: notebookId, title: null })],
  ]

  for (const [label, overrides] of invalidCases) {
    test(`a note with ${label} is rejected as invalid, nothing stored`, async ({
      client,
      assert,
    }) => {
      const user = await UserFactory.create()
      const notebook = await NotebookFactory.merge({ userId: user.id }).create()
      const noteId = uuidv7()

      const response = await pushAs(client, user, [
        mutation({
          entity: 'notes',
          id: noteId,
          data: notePayload(noteId, notebook.id, overrides(notebook.id)),
        }),
      ])

      response.assertStatus(200)
      assert.containsSubset((response.body() as PushBody).results[0], {
        status: 'rejected',
        reason: 'invalid',
      })
      assert.equal(await countRows('notes', user.id), 0)
      assert.equal(await countRows('note_revisions', user.id), 0)
    })
  }

  test('a new entity without its required fields is rejected as invalid', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()

    const response = await pushAs(client, user, [
      mutation({ entity: 'notebooks', id: notebookId, data: { id: notebookId } }),
    ])

    assert.containsSubset((response.body() as PushBody).results[0], { reason: 'invalid' })
    assert.equal(await countRows('notebooks', user.id), 0)
  })

  test('a notebook cannot become its own ancestor', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const parent = await NotebookFactory.merge({ userId: user.id }).create()
    const child = await NotebookFactory.merge({ userId: user.id, parentId: parent.id }).create()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'notebooks',
        id: parent.id,
        baseRevision: 1,
        data: notebookPayload(parent.id, { parent_id: child.id }),
      }),
    ])

    assert.containsSubset((response.body() as PushBody).results[0], { reason: 'invalid' })
    const row = await db.from('notebooks').where('id', parent.id).first()
    assert.isNull(row.parent_id)
  })

  test('later mutations of a batch still run after a rejection', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const [bad, good] = [uuidv7(), uuidv7()]

    const response = await pushAs(client, user, [
      mutation({ entity: 'notes', id: bad, data: notePayload(bad, uuidv7()) }),
      mutation({ entity: 'notes', id: good, data: notePayload(good, notebook.id) }),
    ])

    assert.deepEqual(
      (response.body() as PushBody).results.map((result) => result.status),
      ['rejected', 'accepted']
    )
  })
})

test.group('Sync push: request validation and access', (group) => {
  setupHttpGroup(group)

  test('requires a session', async ({ client }) => {
    const response = await client.post('/api/sync/push').json({ mutations: [] })

    response.assertStatus(401)
  })

  test(`refuses more than ${maxPushMutations} mutations`, async ({ client, assert }) => {
    const user = await UserFactory.create()
    const notebookId = uuidv7()
    const mutations = Array.from({ length: maxPushMutations + 1 }, () =>
      mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) })
    )

    const response = await pushAs(client, user, mutations)

    response.assertStatus(422)
    assert.equal(await countRows('notebooks', user.id), 0)
    assert.equal(await countRows('sync_mutations', user.id), 0)
  })

  test('refuses a malformed mutation envelope', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      {
        ...mutation({ entity: 'notebooks', id, data: notebookPayload(id) }),
        entity: 'users' as never,
      },
    ])

    response.assertStatus(422)
    assert.equal(await countRows('notebooks', user.id), 0)
  })

  test('is rate limited per user', async ({ client }) => {
    const user = await UserFactory.create()
    for (let attempt = 0; attempt < 120; attempt++) {
      await pushAs(client, user, [])
    }

    const response = await pushAs(client, user, [])

    response.assertStatus(429)
  })
})
