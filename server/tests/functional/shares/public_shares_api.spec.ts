import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import {
  publicSharedAttachmentApiPath,
  publicSharedNoteApiPath,
  shareErrorCodes,
  type PublicSharedNoteResponse,
  type SharedNoteResponse,
} from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { generatePublicSlug } from '#helpers/public_slug'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiterForTestClient } from '#tests/utils/sync'
import { deleteAttachmentAs, imageBytes, sha256Of, uploadAs } from '#tests/utils/attachments'
import { setNoteTrashedAt, shareAs, unshareAs } from '#tests/utils/shares'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

/** A note shared through the API, as its owner would do. */
async function shareNote(client: ApiClient, owner: User, noteId: string): Promise<string> {
  const response = await shareAs(client, owner, noteId)
  return (response.body() as SharedNoteResponse).share.public_slug
}

async function sharedNoteOf(client: ApiClient) {
  const owner = await UserFactory.create()
  const note = await NoteFactory.merge({ userId: owner.id }).create()
  const slug = await shareNote(client, owner, note.id)
  return { owner, note, slug }
}

/** The one answer of everything that is not a live link. */
function assertSharedNotFound(
  assert: { deepEqual(a: unknown, b: unknown): void; equal(a: unknown, b: unknown): void },
  response: ApiResponse
) {
  response.assertStatus(404)
  assert.deepEqual(Object.keys(response.body() as object).sort(), ['code', 'message'])
  assert.equal((response.body() as { code?: string }).code, shareErrorCodes.notFound)
  assert.equal(response.header('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.header('cache-control'), 'private, no-store')
}

test.group('Public shares: GET /api/shared/:slug', (group) => {
  setupHttpGroup(group)

  test('answers the note text to a visitor without any account', async ({ client, assert }) => {
    const { note, slug } = await sharedNoteOf(client)

    const response = await client.get(publicSharedNoteApiPath(slug))

    response.assertStatus(200)
    const body = response.body() as PublicSharedNoteResponse
    assert.deepEqual(body, {
      note: {
        title: note.title,
        body: note.body,
        updated_at: note.updatedAt.toUTC().toISO()!,
      },
    })
  })

  test('answers exactly three keys and nothing of the account', async ({ client, assert }) => {
    const { owner, note, slug } = await sharedNoteOf(client)

    const response = await client.get(publicSharedNoteApiPath(slug))

    const body = response.body() as PublicSharedNoteResponse
    assert.deepEqual(Object.keys(body), ['note'])
    assert.deepEqual(Object.keys(body.note).sort(), ['body', 'title', 'updated_at'])
    const text = response.text()
    assert.notInclude(text, owner.id)
    assert.notInclude(text, owner.email)
    assert.notInclude(text, note.id)
    assert.notInclude(text, note.notebookId)
  })

  test('keeps the answer out of search engines and caches', async ({ client, assert }) => {
    const { slug } = await sharedNoteOf(client)

    const response = await client.get(publicSharedNoteApiPath(slug))

    assert.equal(response.header('x-robots-tag'), 'noindex, nofollow')
    assert.equal(response.header('cache-control'), 'private, no-store')
  })

  test('answers the current state of the note', async ({ client, assert }) => {
    const { note, slug } = await sharedNoteOf(client)
    await db.from('notes').where('id', note.id).update({ title: 'Renamed', body: 'New text' })

    const response = await client.get(publicSharedNoteApiPath(slug))

    assert.containSubset(response.body(), { note: { title: 'Renamed', body: 'New text' } })
  })

  test('answers the same to a signed-in stranger and to the owner', async ({ client, assert }) => {
    const { owner, slug } = await sharedNoteOf(client)
    const stranger = await UserFactory.create()

    const anonymous = await client.get(publicSharedNoteApiPath(slug))
    const asStranger = await client.get(publicSharedNoteApiPath(slug)).loginAs(stranger)
    const asOwner = await client.get(publicSharedNoteApiPath(slug)).loginAs(owner)

    assert.deepEqual(asStranger.body(), anonymous.body())
    assert.deepEqual(asOwner.body(), anonymous.body())
  })

  test('answers 404 once the link is revoked', async ({ client, assert }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    await unshareAs(client, owner, note.id)

    const response = await client.get(publicSharedNoteApiPath(slug))

    assertSharedNotFound(assert, response)
  })

  test('a revoked link stays dead when the note is shared again', async ({ client, assert }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    await unshareAs(client, owner, note.id)
    const newSlug = await shareNote(client, owner, note.id)

    const old = await client.get(publicSharedNoteApiPath(slug))
    const current = await client.get(publicSharedNoteApiPath(newSlug))

    assertSharedNotFound(assert, old)
    current.assertStatus(200)
  })

  test('answers 404 while the note is in the trash and 200 again once restored', async ({
    client,
    assert,
  }) => {
    const { note, slug } = await sharedNoteOf(client)

    await setNoteTrashedAt(note.id, new Date())
    const trashed = await client.get(publicSharedNoteApiPath(slug))
    await setNoteTrashedAt(note.id, null)
    const restored = await client.get(publicSharedNoteApiPath(slug))

    assertSharedNotFound(assert, trashed)
    restored.assertStatus(200)
  })

  test('answers 404 for a deleted note', async ({ client, assert }) => {
    const { note, slug } = await sharedNoteOf(client)
    await db.from('notes').where('id', note.id).update({ deleted_at: new Date() })

    const response = await client.get(publicSharedNoteApiPath(slug))

    assertSharedNotFound(assert, response)
  })

  test('answers 404 for the link of a deleted account', async ({ client, assert }) => {
    const { owner, slug } = await sharedNoteOf(client)
    await db.from('users').where('id', owner.id).update({ deleted_at: new Date() })

    const response = await client.get(publicSharedNoteApiPath(slug))

    assertSharedNotFound(assert, response)
  })

  test('answers 404 for an unknown slug', async ({ client, assert }) => {
    await sharedNoteOf(client)

    const response = await client.get(publicSharedNoteApiPath(generatePublicSlug()))

    assertSharedNotFound(assert, response)
  })

  test('answers 404 for malformed slugs, ids of the account included', async ({
    client,
    assert,
  }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const share = await db.from('shared_notes').where('note_id', note.id).firstOrFail()
    const malformed = [
      'short',
      slug.slice(0, 21),
      `${slug}A`,
      `${slug.slice(0, 21)}%2B`,
      note.id,
      owner.id,
      share.id,
      '%25',
    ]

    const responses = []
    for (const candidate of malformed) {
      responses.push(await client.get(`/api/shared/${candidate}`))
    }

    responses.map((response) => assertSharedNotFound(assert, response))
  })

  test('gives no oracle: every dead link gets the very same body', async ({ client, assert }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const trashedNote = await NoteFactory.apply('trashed').merge({ userId: owner.id }).create()
    const ofTrashed = await SharedNoteFactory.merge({
      userId: owner.id,
      noteId: trashedNote.id,
    }).create()
    await unshareAs(client, owner, note.id)

    const unknown = await client.get(publicSharedNoteApiPath(generatePublicSlug()))
    const revoked = await client.get(publicSharedNoteApiPath(slug))
    const trashed = await client.get(publicSharedNoteApiPath(ofTrashed.publicSlug))
    const malformed = await client.get('/api/shared/nope')

    assert.deepEqual(revoked.body(), unknown.body())
    assert.deepEqual(trashed.body(), unknown.body())
    assert.deepEqual(malformed.body(), unknown.body())
  })

  test('is rate limited per IP, with the same headers', async ({ client, assert }) => {
    const { slug } = await sharedNoteOf(client)
    await exhaustLimiterForTestClient({
      name: 'public_share_ip',
      limit: apiRateLimits.publicSharePerIp,
    })

    const response = await client.get(publicSharedNoteApiPath(slug))

    response.assertStatus(429)
    assert.equal(response.header('x-robots-tag'), 'noindex, nofollow')
    assert.equal(response.header('cache-control'), 'private, no-store')
  })
})

test.group('Public shares: GET /api/shared/:slug/attachments/:id', (group) => {
  setupHttpGroup(group)

  test('serves an image of the shared note with safe headers', async ({ client, assert }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const id = uuidv7()
    const bytes = imageBytes('image/webp', 500)
    await uploadAs(client, owner, { id, noteId: note.id, bytes, mime: 'image/webp' })

    const response = await client.get(publicSharedAttachmentApiPath(slug, id))

    response.assertStatus(200)
    assert.isTrue(Buffer.from(response.response.body).equals(bytes))
    assert.equal(response.header('content-type'), 'image/webp')
    assert.equal(response.header('x-content-type-options'), 'nosniff')
    assert.equal(response.header('content-disposition'), 'inline')
    assert.equal(response.header('content-security-policy'), "default-src 'none'; sandbox")
    assert.equal(response.header('etag'), `"${sha256Of(bytes)}"`)
    assert.equal(response.header('cache-control'), 'private, no-cache')
    assert.equal(response.header('x-robots-tag'), 'noindex, nofollow')
  })

  test('answers 304 without a body when If-None-Match carries the ETag', async ({
    client,
    assert,
  }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const id = uuidv7()
    const bytes = imageBytes()
    await uploadAs(client, owner, { id, noteId: note.id, bytes })

    const response = await client
      .get(publicSharedAttachmentApiPath(slug, id))
      .header('If-None-Match', `"${sha256Of(bytes)}"`)

    response.assertStatus(304)
    assert.lengthOf(response.response.text ?? '', 0)
    assert.equal(response.header('cache-control'), 'private, no-cache')
  })

  test('answers 404 for an image of another note of the same owner', async ({ client, assert }) => {
    const { owner, slug } = await sharedNoteOf(client)
    const other = await NoteFactory.merge({ userId: owner.id }).create()
    const id = uuidv7()
    await uploadAs(client, owner, { id, noteId: other.id })

    const response = await client.get(publicSharedAttachmentApiPath(slug, id))

    assertSharedNotFound(assert, response)
  })

  test('answers 404 for an image of another account', async ({ client, assert }) => {
    const { slug } = await sharedNoteOf(client)
    const stranger = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: stranger.id }).create()
    const id = uuidv7()
    await uploadAs(client, stranger, { id, noteId: note.id })

    const response = await client.get(publicSharedAttachmentApiPath(slug, id))

    assertSharedNotFound(assert, response)
  })

  test('answers 404, not 304, for a revoked link even with the right ETag', async ({
    client,
    assert,
  }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const id = uuidv7()
    const bytes = imageBytes()
    await uploadAs(client, owner, { id, noteId: note.id, bytes })
    await unshareAs(client, owner, note.id)

    const response = await client
      .get(publicSharedAttachmentApiPath(slug, id))
      .header('If-None-Match', `"${sha256Of(bytes)}"`)

    assertSharedNotFound(assert, response)
  })

  test('answers 404 while the note is in the trash and for a deleted account', async ({
    client,
    assert,
  }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const id = uuidv7()
    await uploadAs(client, owner, { id, noteId: note.id })

    await setNoteTrashedAt(note.id, new Date())
    const trashed = await client.get(publicSharedAttachmentApiPath(slug, id))
    await setNoteTrashedAt(note.id, null)
    const restored = await client.get(publicSharedAttachmentApiPath(slug, id))
    await db.from('users').where('id', owner.id).update({ deleted_at: new Date() })
    const deletedAccount = await client.get(publicSharedAttachmentApiPath(slug, id))

    assertSharedNotFound(assert, trashed)
    restored.assertStatus(200)
    assertSharedNotFound(assert, deletedAccount)
  })

  test('answers 404 for a deleted, an unknown and a malformed attachment id', async ({
    client,
    assert,
  }) => {
    const { owner, note, slug } = await sharedNoteOf(client)
    const id = uuidv7()
    await uploadAs(client, owner, { id, noteId: note.id })
    await deleteAttachmentAs(client, owner, id)

    const deleted = await client.get(publicSharedAttachmentApiPath(slug, id))
    const unknown = await client.get(publicSharedAttachmentApiPath(slug, uuidv7()))
    const malformed = await client.get(`/api/shared/${slug}/attachments/not-a-uuid`)

    assertSharedNotFound(assert, deleted)
    assertSharedNotFound(assert, unknown)
    assertSharedNotFound(assert, malformed)
  })

  test('answers 404 for a malformed or unknown slug with a real attachment id', async ({
    client,
    assert,
  }) => {
    const { owner, note } = await sharedNoteOf(client)
    const id = uuidv7()
    await uploadAs(client, owner, { id, noteId: note.id })

    const unknown = await client.get(publicSharedAttachmentApiPath(generatePublicSlug(), id))
    const malformed = await client.get(`/api/shared/nope/attachments/${id}`)

    assertSharedNotFound(assert, unknown)
    assertSharedNotFound(assert, malformed)
  })

  test('is rate limited per IP', async ({ client }) => {
    const { slug } = await sharedNoteOf(client)
    await exhaustLimiterForTestClient({
      name: 'public_share_attachments_ip',
      limit: apiRateLimits.publicShareAttachmentsPerIp,
    })

    const response = await client.get(publicSharedAttachmentApiPath(slug, uuidv7()))

    response.assertStatus(429)
  })
})
