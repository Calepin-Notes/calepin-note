import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import {
  userRevisionAuthor,
  type Note,
  type NoteRevisionsResponse,
  type SyncPullResponse,
} from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { pullAs } from '#tests/utils/sync'

test.group('Note revisions: list', (group) => {
  setupHttpGroup(group)

  test('lists the revisions of a note, newest first', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 3 }).create()
    await NoteRevisionFactory.merge([
      { userId: user.id, noteId: note.id, revision: 1 },
      { userId: user.id, noteId: note.id, revision: 3 },
      { userId: user.id, noteId: note.id, revision: 2 },
    ]).createMany(3)

    const response = await client.get(`/api/notes/${note.id}/revisions`).loginAs(user)

    response.assertStatus(200)
    const { revisions } = response.body() as NoteRevisionsResponse
    assert.deepEqual(
      revisions.map((revision) => revision.revision),
      [3, 2, 1]
    )
    assert.deepEqual(Object.keys(revisions[0]!).sort(), [
      'author',
      'body',
      'created_at',
      'id',
      'note_id',
      'revision',
      'title',
    ])
  })

  test('does not mix the revisions of another note', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    await NoteRevisionFactory.merge({ userId: user.id, noteId: other!.id }).create()

    const response = await client.get(`/api/notes/${note!.id}/revisions`).loginAs(user)

    assert.deepEqual((response.body() as NoteRevisionsResponse).revisions, [])
  })

  test('answers 404 for an unknown or deleted note', async ({ client }) => {
    const user = await UserFactory.create()
    const deleted = await NoteFactory.merge({ userId: user.id }).apply('deleted').create()

    const unknown = await client.get(`/api/notes/${uuidv7()}/revisions`).loginAs(user)
    const gone = await client.get(`/api/notes/${deleted.id}/revisions`).loginAs(user)

    unknown.assertStatus(404)
    gone.assertStatus(404)
  })

  test('answers 404 for a malformed id', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/notes/not-a-uuid/revisions').loginAs(user)

    response.assertStatus(404)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.get(`/api/notes/${uuidv7()}/revisions`)

    response.assertStatus(401)
  })
})

test.group('Note revisions: restore', (group) => {
  setupHttpGroup(group)

  test('restores the title and body through the sync write path', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 4, title: 'Now' }).create()
    const revision = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: note.id,
      revision: 2,
      title: 'Before',
      body: 'Old body',
    }).create()

    const response = await client
      .post(`/api/notes/${note.id}/revisions/${revision.id}/restore`)
      .loginAs(user)

    response.assertStatus(200)
    const restored = (response.body() as { data: Note }).data
    assert.containsSubset(restored, { id: note.id, title: 'Before', body: 'Old body', revision: 5 })
    assert.isAbove(restored.sync_seq, note.syncSeq)
    const latest = await db
      .from('note_revisions')
      .where('note_id', note.id)
      .orderBy('revision', 'desc')
      .first()
    assert.deepEqual(
      [latest.revision, latest.title, latest.author],
      [5, 'Before', userRevisionAuthor]
    )
  })

  test('the restored note reaches other devices on the next pull', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const revision = await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id }).create()

    await client.post(`/api/notes/${note.id}/revisions/${revision.id}/restore`).loginAs(user)
    const pulled = await pullAs(client, user, { since: note.syncSeq })

    const ids = (pulled.body() as SyncPullResponse).changes.map((change) => change.data.id)
    assert.deepEqual(ids, [note.id])
  })

  test('answers 404 for an unknown revision', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await client
      .post(`/api/notes/${note.id}/revisions/${uuidv7()}/restore`)
      .loginAs(user)

    response.assertStatus(404)
    response.assertBodyContains({ code: 'E_NOTE_REVISION_NOT_FOUND' })
  })

  test('requires a session', async ({ client }) => {
    const response = await client.post(`/api/notes/${uuidv7()}/revisions/${uuidv7()}/restore`)

    response.assertStatus(401)
  })
})
