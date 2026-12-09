import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import {
  expectedUserHeader,
  userRevisionAuthor,
  type NoteRestoreResponse,
  type NoteRevisionResponse,
  type NoteRevisionsResponse,
  type SyncPullResponse,
} from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import {
  exhaustLimiter,
  listRevisionsAs,
  pullAs,
  restoreRevisionAs,
  showRevisionAs,
  exhaustLimiterForTestClient,
} from '#tests/utils/sync'

test.group('Note revisions: list', (group) => {
  setupHttpGroup(group)

  test('lists the revisions of a note, newest first, without bodies', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id, revision: 3 }).create()
    await NoteRevisionFactory.merge([
      { userId: user.id, noteId: note.id, revision: 1 },
      { userId: user.id, noteId: note.id, revision: 3 },
      { userId: user.id, noteId: note.id, revision: 2 },
    ]).createMany(3)

    const response = await listRevisionsAs(client, user, note.id)

    response.assertStatus(200)
    const { revisions } = response.body() as NoteRevisionsResponse
    assert.deepEqual(
      revisions.map((revision) => revision.revision),
      [3, 2, 1]
    )
    assert.deepEqual(Object.keys(revisions[0]!).sort(), [
      'author',
      'author_kind',
      'body_length',
      'created_at',
      'id',
      'note_id',
      'revision',
      'title',
    ])
  })

  test('gives the body length in characters', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id, body: 'héllo 😀' }).create()

    const response = await listRevisionsAs(client, user, note.id)

    const [revision] = (response.body() as NoteRevisionsResponse).revisions
    assert.equal(revision!.body_length, 7)
  })

  test('does not mix the revisions of another note', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    await NoteRevisionFactory.merge({ userId: user.id, noteId: other!.id }).create()

    const response = await listRevisionsAs(client, user, note!.id)

    assert.deepEqual((response.body() as NoteRevisionsResponse).revisions, [])
  })

  test('answers 404 for an unknown or deleted note', async ({ client }) => {
    const user = await UserFactory.create()
    const deleted = await NoteFactory.merge({ userId: user.id }).apply('deleted').create()

    const unknown = await listRevisionsAs(client, user, uuidv7())
    const gone = await listRevisionsAs(client, user, deleted.id)

    unknown.assertStatus(404)
    gone.assertStatus(404)
  })

  test('answers 404 for a malformed id', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await listRevisionsAs(client, user, 'not-a-uuid')

    response.assertStatus(404)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.get(`/api/notes/${uuidv7()}/revisions`)

    response.assertStatus(401)
  })

  test('is rate limited per user', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await exhaustLimiter({
      name: 'revisions',
      key: `user:${user.id}`,
      limit: apiRateLimits.revisionsPerUser,
    })

    const response = await listRevisionsAs(client, user, note.id)

    response.assertStatus(429)
  })

  test('is rate limited per IP, whatever the account', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await exhaustLimiterForTestClient({
      name: 'revisions_ip',
      limit: apiRateLimits.revisionsPerIp,
    })

    const response = await listRevisionsAs(client, user, note.id)

    response.assertStatus(429)
  })
})

test.group('Note revisions: show', (group) => {
  setupHttpGroup(group)

  test('returns one revision with its body', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const revision = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: note.id,
      revision: 2,
      title: 'Before',
      body: 'Old body',
    }).create()

    const response = await showRevisionAs(client, user, {
      noteId: note.id,
      revisionId: revision.id,
    })

    response.assertStatus(200)
    const body = response.body() as NoteRevisionResponse
    assert.deepEqual(Object.keys(body), ['revision'])
    assert.deepEqual(body.revision, {
      id: revision.id,
      note_id: note.id,
      revision: 2,
      title: 'Before',
      body: 'Old body',
      author: userRevisionAuthor,
      author_kind: 'user',
      created_at: revision.createdAt.toUTC().toISO()!,
    })
  })

  test('answers 404 for an unknown revision or a revision of another note', async ({ client }) => {
    const user = await UserFactory.create()
    const [note, other] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    const otherRevision = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: other!.id,
    }).create()

    const unknown = await showRevisionAs(client, user, { noteId: note!.id, revisionId: uuidv7() })
    const mixed = await showRevisionAs(client, user, {
      noteId: note!.id,
      revisionId: otherRevision.id,
    })

    unknown.assertStatus(404)
    unknown.assertBodyContains({ code: 'E_NOTE_REVISION_NOT_FOUND' })
    mixed.assertStatus(404)
  })

  test('answers 404 for a deleted note', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).apply('deleted').create()
    const revision = await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id }).create()

    const response = await showRevisionAs(client, user, {
      noteId: note.id,
      revisionId: revision.id,
    })

    response.assertStatus(404)
    response.assertBodyContains({ code: 'E_NOTE_NOT_FOUND' })
  })

  test('requires a session', async ({ client }) => {
    const response = await client
      .get(`/api/notes/${uuidv7()}/revisions/${uuidv7()}`)
      .header(expectedUserHeader, uuidv7())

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

    const response = await restoreRevisionAs(client, user, {
      noteId: note.id,
      revisionId: revision.id,
    })

    response.assertStatus(200)
    const body = response.body() as NoteRestoreResponse
    assert.deepEqual(Object.keys(body), ['note'])
    const restored = body.note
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

    await restoreRevisionAs(client, user, { noteId: note.id, revisionId: revision.id })
    const pulled = await pullAs(client, user, { since: note.syncSeq })

    const ids = (pulled.body() as SyncPullResponse).changes.map((change) => change.data.id)
    assert.deepEqual(ids, [note.id])
  })

  test('answers 404 for an unknown revision', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await restoreRevisionAs(client, user, {
      noteId: note.id,
      revisionId: uuidv7(),
    })

    response.assertStatus(404)
    response.assertBodyContains({ code: 'E_NOTE_REVISION_NOT_FOUND' })
  })

  test('requires a session', async ({ client }) => {
    const response = await client.post(`/api/notes/${uuidv7()}/revisions/${uuidv7()}/restore`)

    response.assertStatus(401)
  })
})
