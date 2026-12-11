import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import { noteErrorCodes, publicSlugPattern, type SharedNoteResponse } from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter } from '#tests/utils/sync'
import { setNoteTrashedAt, shareAs, shareRows, unshareAs } from '#tests/utils/shares'
import { createAgentToken } from '#tests/utils/agents'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

async function totalShares(): Promise<number> {
  const rows = await db.from('shared_notes').count('* as total')
  return Number(rows[0].total)
}

test.group('Note shares: POST /api/notes/:id/share', (group) => {
  setupHttpGroup(group)

  test('creates the link and answers 201 with the share', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await shareAs(client, user, note.id)

    response.assertStatus(201)
    const body = response.body() as SharedNoteResponse
    assert.deepEqual(Object.keys(body), ['share'])
    assert.containSubset(body.share, {
      user_id: user.id,
      note_id: note.id,
      revoked_at: null,
      deleted_at: null,
      revision: 1,
    })
    assert.match(body.share.public_slug, publicSlugPattern)
    assert.isAbove(body.share.sync_seq, 0)
    assert.deepEqual(Object.keys(body.share).sort(), [
      'created_at',
      'deleted_at',
      'id',
      'note_id',
      'public_slug',
      'revision',
      'revoked_at',
      'sync_seq',
      'updated_at',
      'user_id',
    ])
  })

  test('answers 200 with the existing link when the note is already shared', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = await shareAs(client, user, note.id)

    const second = await shareAs(client, user, note.id)

    second.assertStatus(200)
    assert.deepEqual(second.body(), first.body())
    assert.equal(await totalShares(), 1)
  })

  test('creates a new link with a new slug after a revocation', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = await shareAs(client, user, note.id)
    await unshareAs(client, user, note.id)

    const second = await shareAs(client, user, note.id)

    second.assertStatus(201)
    const before = (first.body() as SharedNoteResponse).share
    const after = (second.body() as SharedNoteResponse).share
    assert.notEqual(after.id, before.id)
    assert.notEqual(after.public_slug, before.public_slug)
    assert.equal(await totalShares(), 2)
  })

  test('ignores a body: owner, slug and note cannot be chosen by the client', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()

    const response = await shareAs(client, alice!, note.id).json({
      user_id: bob!.id,
      note_id: uuidv7(),
      public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
    })

    response.assertStatus(201)
    const share = (response.body() as SharedNoteResponse).share
    assert.equal(share.user_id, alice!.id)
    assert.equal(share.note_id, note.id)
    assert.notEqual(share.public_slug, 'AAAAAAAAAAAAAAAAAAAAAA')
  })

  test('answers 404 for the note of another user and stores nothing', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()

    const response = await shareAs(client, bob!, note.id)

    response.assertStatus(404)
    assert.equal((response.body() as { code?: string }).code, noteErrorCodes.noteNotFound)
    assert.equal(await totalShares(), 0)
  })

  test('answers the same 404 for an unknown, a deleted and a trashed note', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const deleted = await NoteFactory.apply('deleted').merge({ userId: user.id }).create()
    const trashed = await NoteFactory.apply('trashed').merge({ userId: user.id }).create()
    const foreign = await NoteFactory.create()

    const reference = await shareAs(client, user, foreign.id)
    const responses = [
      await shareAs(client, user, uuidv7()),
      await shareAs(client, user, deleted.id),
      await shareAs(client, user, trashed.id),
    ]

    reference.assertStatus(404)
    responses.map((response) => response.assertStatus(404))
    responses.map((response) => assert.deepEqual(response.body(), reference.body()))
    assert.equal(await totalShares(), 0)
  })

  test('answers 404 for an id that is not a UUID', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await shareAs(client, user, 'not-a-uuid')

    response.assertStatus(404)
  })

  test('answers 401 when signed out and stores nothing', async ({ client, assert }) => {
    const note = await NoteFactory.create()

    const response = await client.post(`/api/notes/${note.id}/share`)

    response.assertStatus(401)
    assert.equal(await totalShares(), 0)
  })

  test('refuses an MCP token: the session only', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const { secret } = await createAgentToken(user)

    const response = await client.post(`/api/notes/${note.id}/share`).bearerToken(secret)

    response.assertStatus(401)
    assert.equal(await totalShares(), 0)
  })

  test('answers 409 without the expected-user header', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await client.post(`/api/notes/${note.id}/share`).loginAs(user)

    response.assertStatus(409)
    assert.equal(await totalShares(), 0)
  })

  test('is rate limited per account', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await exhaustLimiter({
      name: 'revisions',
      key: `user:${user.id}`,
      limit: apiRateLimits.revisionsPerUser,
    })

    const response = await shareAs(client, user, note.id)

    response.assertStatus(429)
  })
})

test.group('Note shares: DELETE /api/notes/:id/share', (group) => {
  setupHttpGroup(group)

  test('answers 204 and revokes the link with a new revision and sync_seq', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const shared = await shareAs(client, user, note.id)
    const created = shared.body() as SharedNoteResponse

    const response = await unshareAs(client, user, note.id)

    response.assertStatus(204)
    const [row] = await shareRows(note.id)
    assert.isNotNull(row!.revoked_at)
    assert.isNull(row!.deleted_at)
    assert.equal(row!.revision, 2)
    assert.isAbove(Number(row!.sync_seq), created.share.sync_seq)
  })

  test('answers 204 and changes nothing when the note is not shared', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await SharedNoteFactory.apply('revoked').merge({ userId: user.id, noteId: note.id }).create()
    const before = await shareRows(note.id)

    const response = await unshareAs(client, user, note.id)
    const again = await unshareAs(client, user, note.id)

    response.assertStatus(204)
    again.assertStatus(204)
    assert.deepEqual(await shareRows(note.id), before)
  })

  test('answers 404 for the note of another user and leaves its link alive', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    await SharedNoteFactory.merge({ userId: alice!.id, noteId: note.id }).create()

    const response = await unshareAs(client, bob!, note.id)

    response.assertStatus(404)
    assert.equal((response.body() as { code?: string }).code, noteErrorCodes.noteNotFound)
    const [row] = await shareRows(note.id)
    assert.isNull(row!.revoked_at)
    assert.equal(row!.revision, 1)
  })

  test('answers 404 for an unknown and a deleted note', async ({ client }) => {
    const user = await UserFactory.create()
    const deleted = await NoteFactory.apply('deleted').merge({ userId: user.id }).create()

    const responses = [
      await unshareAs(client, user, uuidv7()),
      await unshareAs(client, user, deleted.id),
    ]

    responses.map((response) => response.assertStatus(404))
  })

  test('revokes the link of a note in the trash', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const trashed = await NoteFactory.merge({ userId: user.id }).create()
    await SharedNoteFactory.merge({ userId: user.id, noteId: trashed.id }).create()
    await setNoteTrashedAt(trashed.id, new Date())

    const response = await unshareAs(client, user, trashed.id)

    response.assertStatus(204)
    const [row] = await shareRows(trashed.id)
    assert.isNotNull(row!.revoked_at)
  })

  test('answers 401 when signed out and revokes nothing', async ({ client, assert }) => {
    const share = await SharedNoteFactory.create()

    const response = await client.delete(`/api/notes/${share.noteId}/share`)

    response.assertStatus(401)
    const [row] = await shareRows(share.noteId)
    assert.isNull(row!.revoked_at)
  })

  test('answers 409 without the expected-user header', async ({ client }) => {
    const user = await UserFactory.create()
    const share = await SharedNoteFactory.merge({ userId: user.id }).create()

    const response = await client.delete(`/api/notes/${share.noteId}/share`).loginAs(user)

    response.assertStatus(409)
  })
})
