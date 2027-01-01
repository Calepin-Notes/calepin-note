import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import {
  attachmentErrorCodes,
  expectedUserHeader,
  maxAttachmentBytes,
  maxProAttachmentBytes,
  type Attachment,
} from '@calepin/shared'
import { apiRateLimits } from '#start/limiter'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiterForTestClient } from '#tests/utils/sync'
import {
  deleteAttachmentAs,
  downloadAs,
  imageBytes,
  sha256Of,
  uploadAs,
} from '#tests/utils/attachments'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { planCatalogue } from '#constants/plans'

const freeStorageQuota = planCatalogue.free.storageQuotaBytes

async function rowCount(userId?: string): Promise<number> {
  const query = db.from('attachments')
  const rows = await (userId ? query.where('user_id', userId) : query).count('* as total')
  return Number(rows[0].total)
}

/** Rows of 1 MB each until the account holds exactly its quota. */
async function fillQuota(userId: string, noteId: string, deleted = false) {
  const count = freeStorageQuota / maxAttachmentBytes
  const factory = deleted ? AttachmentFactory.apply('deleted') : AttachmentFactory
  await factory.merge({ userId, noteId, sizeBytes: maxAttachmentBytes }).createMany(count)
}

test.group('Attachments: upload', (group) => {
  setupHttpGroup(group)

  test('stores a file and answers 201 with its metadata', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    const bytes = imageBytes('image/png', 300)

    const response = await uploadAs(client, user, { id, noteId: note.id, bytes })

    response.assertStatus(201)
    const body = response.body() as Attachment
    assert.containSubset(body, {
      id,
      user_id: user.id,
      note_id: note.id,
      filename: 'schéma 1.png',
      mime_type: 'image/png',
      size_bytes: 300,
      sha256: sha256Of(bytes),
      revision: 1,
      deleted_at: null,
    })
    assert.isAbove(body.sync_seq, 0)
    assert.notProperty(body, 'path')
  })

  test('re-sending the same file answers 200 and changes nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    const first = await uploadAs(client, user, { id, noteId: note.id })

    const second = await uploadAs(client, user, { id, noteId: note.id })

    second.assertStatus(200)
    assert.deepEqual(second.body(), first.body())
    assert.equal(await rowCount(), 1)
  })

  test('re-sending a file with another hash is a conflict', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    await uploadAs(client, user, { id, noteId: note.id })

    const response = await uploadAs(client, user, {
      id,
      noteId: note.id,
      bytes: imageBytes('image/png', 300, 9),
    })

    response.assertStatus(409)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.conflict)
  })

  test('refuses a missing header and writes nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const request = client
      .put(`/api/attachments/${uuidv7()}`)
      .loginAs(user)
      .header(expectedUserHeader, user.id)
      .header('Content-Type', 'image/png')
      .header('X-Attachment-Note-Id', note.id)
    request.request.send(imageBytes())
    const response = await request

    response.assertStatus(422)
    assert.equal(await rowCount(), 0)
  })

  test('refuses a malformed sha256 header', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, { noteId: note.id, sha256: 'abc' })

    response.assertStatus(422)
    assert.equal(await rowCount(), 0)
  })

  test('refuses a sha256 that does not match the bytes', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, {
      noteId: note.id,
      sha256: sha256Of(Buffer.from('other')),
    })

    response.assertStatus(422)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.checksumMismatch)
    assert.equal(await rowCount(), 0)
  })

  test('refuses a MIME type outside the allow-list (415)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, { noteId: note.id, mime: 'image/svg+xml' })

    response.assertStatus(415)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.unsupportedType)
    assert.equal(await rowCount(), 0)
  })

  test('refuses bytes that are not the declared image type', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const script = Buffer.from('<script>alert(1)</script>')

    const response = await uploadAs(client, user, { noteId: note.id, bytes: script })
    const mismatch = await uploadAs(client, user, {
      noteId: note.id,
      bytes: imageBytes('image/jpeg'),
      mime: 'image/png',
    })

    response.assertStatus(415)
    mismatch.assertStatus(415)
    assert.equal(await rowCount(), 0)
  })

  /**
   * The server refuses from the `Content-Length` header and closes the
   * connection: the client, still writing the megabyte, sometimes gets
   * `write EPIPE` instead of the answer. `postDeclaringLength` avoids that
   * race for JSON, but cannot carry this session: the test is tried again.
   */
  test('refuses a file over 1 MB (413)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, {
      noteId: note.id,
      bytes: imageBytes('image/png', maxAttachmentBytes + 1),
    })

    response.assertStatus(413)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.tooLarge)
    assert.equal(await rowCount(), 0)
  }).retry(2)

  test('re-sending an id with another note is a conflict', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const [one, two] = await NoteFactory.merge({ userId: user.id }).createMany(2)
    const id = uuidv7()
    await uploadAs(client, user, { id, noteId: one!.id })

    const response = await uploadAs(client, user, { id, noteId: two!.id })

    response.assertStatus(409)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.conflict)
  })

  test('accepts a file of exactly 1 MB', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, {
      noteId: note.id,
      bytes: imageBytes('image/png', maxAttachmentBytes),
    })

    response.assertStatus(201)
  })

  test('accepts a file of 10 MB on the paid plan, not one byte more', async ({ client }) => {
    const user = await UserFactory.apply('pro').create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const send = (size: number) =>
      uploadAs(client, user, { noteId: note.id, bytes: imageBytes('image/png', size) })

    const accepted = await send(maxProAttachmentBytes)
    const refused = await send(maxProAttachmentBytes + 1)

    accepted.assertStatus(201)
    refused.assertStatus(413)
  }).retry(2)

  test('refuses a file beyond the account quota (413)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await fillQuota(user.id, note.id)

    const response = await uploadAs(client, user, { noteId: note.id, bytes: imageBytes() })

    response.assertStatus(413)
    assert.equal((response.body() as { code?: string }).code, attachmentErrorCodes.quotaExceeded)
    assert.equal(await rowCount(), freeStorageQuota / maxAttachmentBytes)
  })

  test('does not count deleted attachments in the quota', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await fillQuota(user.id, note.id, true)

    const response = await uploadAs(client, user, { noteId: note.id })

    response.assertStatus(201)
  })

  test('answers 404 for the note of another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()

    const response = await uploadAs(client, bob!, { noteId: note.id })

    response.assertStatus(404)
    assert.equal(await rowCount(), 0)
  })

  test('answers 404 for a deleted note', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.apply('deleted').merge({ userId: user.id }).create()

    const response = await uploadAs(client, user, { noteId: note.id })

    response.assertStatus(404)
  })

  test('answers 404 for an id held by another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const aliceNote = await NoteFactory.merge({ userId: alice!.id }).create()
    const bobNote = await NoteFactory.merge({ userId: bob!.id }).create()
    const id = uuidv7()
    await uploadAs(client, alice!, { id, noteId: aliceNote.id })

    const response = await uploadAs(client, bob!, { id, noteId: bobNote.id })

    response.assertStatus(404)
    assert.equal(await rowCount(bob!.id), 0)
  })

  test('answers 401 when signed out', async ({ client }) => {
    const response = await client.put(`/api/attachments/${uuidv7()}`)

    response.assertStatus(401)
  })

  test('answers 409 without the expected-user header', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.put(`/api/attachments/${uuidv7()}`).loginAs(user)

    response.assertStatus(409)
  })

  test('is rate limited per IP', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiterForTestClient({
      name: 'attachments_ip',
      limit: apiRateLimits.attachmentsPerIp,
    })

    const response = await downloadAs(client, user, uuidv7())

    response.assertStatus(429)
  })
})

test.group('Attachments: download', (group) => {
  setupHttpGroup(group)

  test('returns the bytes with the stored type and safe headers', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    const bytes = imageBytes('image/webp', 500)
    await uploadAs(client, user, { id, noteId: note.id, bytes, mime: 'image/webp' })

    const response = await downloadAs(client, user, id)

    response.assertStatus(200)
    assert.equal(response.header('content-type'), 'image/webp')
    assert.equal(response.header('x-content-type-options'), 'nosniff')
    assert.equal(response.header('cache-control'), 'private, no-cache')
    assert.equal(response.header('etag'), `"${sha256Of(bytes)}"`)
    assert.equal(response.header('content-disposition'), 'inline')
    assert.equal(response.header('content-security-policy'), "default-src 'none'; sandbox")
    assert.include(response.header('vary'), 'Cookie')
    assert.isTrue(Buffer.from(response.response.body).equals(bytes))
  })

  test('answers 304 without a body when If-None-Match carries the ETag', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    const bytes = imageBytes('image/png', 300)
    await uploadAs(client, user, { id, noteId: note.id, bytes })

    const response = await downloadAs(client, user, id).header(
      'If-None-Match',
      `"${sha256Of(bytes)}"`
    )

    response.assertStatus(304)
    assert.equal(response.header('etag'), `"${sha256Of(bytes)}"`)
    assert.equal(response.header('cache-control'), 'private, no-cache')
    assert.include(response.header('vary'), 'Cookie')
    assert.lengthOf(response.response.text ?? '', 0)
  })

  test('answers 200 when If-None-Match is another tag', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    await uploadAs(client, user, { id, noteId: note.id })

    const response = await downloadAs(client, user, id).header('If-None-Match', '"other"')

    response.assertStatus(200)
  })

  test('answers 404, not 304, for another user who sends the ETag', async ({ client }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const id = uuidv7()
    const bytes = imageBytes()
    await uploadAs(client, alice!, { id, noteId: note.id, bytes })

    const response = await downloadAs(client, bob!, id).header(
      'If-None-Match',
      `"${sha256Of(bytes)}"`
    )

    response.assertStatus(404)
  })

  test('answers 404 for the attachment of another user', async ({ client }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const id = uuidv7()
    await uploadAs(client, alice!, { id, noteId: note.id })

    const response = await downloadAs(client, bob!, id)

    response.assertStatus(404)
  })

  test('answers 404 for an unknown id and for a deleted attachment', async ({ client }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    await uploadAs(client, user, { id, noteId: note.id })
    await deleteAttachmentAs(client, user, id)

    const deleted = await downloadAs(client, user, id)
    const unknown = await downloadAs(client, user, uuidv7())

    deleted.assertStatus(404)
    unknown.assertStatus(404)
  })

  test('answers 401 when signed out', async ({ client }) => {
    const response = await client.get(`/api/attachments/${uuidv7()}`)

    response.assertStatus(401)
  })
})

test.group('Attachments: delete', (group) => {
  setupHttpGroup(group)

  test('answers 204, tombstones the row with a new sync_seq and removes the file', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()
    const upload = await uploadAs(client, user, { id, noteId: note.id })
    const created = upload.body() as Attachment

    const response = await deleteAttachmentAs(client, user, id)

    response.assertStatus(204)
    const row = await db.from('attachments').where('id', id).firstOrFail()
    assert.isNotNull(row.deleted_at)
    assert.equal(row.revision, 2)
    assert.isAbove(Number(row.sync_seq), created.sync_seq)
    const download = await downloadAs(client, user, id)
    download.assertStatus(404)
  })

  test('answers 404 for another user, a deleted or an unknown attachment', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const id = uuidv7()
    await uploadAs(client, alice!, { id, noteId: note.id })

    const foreign = await deleteAttachmentAs(client, bob!, id)
    const unknown = await deleteAttachmentAs(client, alice!, uuidv7())
    await deleteAttachmentAs(client, alice!, id)
    const again = await deleteAttachmentAs(client, alice!, id)

    foreign.assertStatus(404)
    unknown.assertStatus(404)
    again.assertStatus(404)
    const row = await db.from('attachments').where('id', id).firstOrFail()
    assert.equal(row.revision, 2)
  })

  test('answers 401 when signed out', async ({ client }) => {
    const response = await client.delete(`/api/attachments/${uuidv7()}`)

    response.assertStatus(401)
  })
})
