import { test } from '@japa/runner'
import { Readable } from 'node:stream'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import PublicShareService from '#services/public_share_service'
import AttachmentService from '#services/attachment_service'
import { SharedNoteNotFoundError } from '#exceptions/share_errors'
import { generatePublicSlug } from '#helpers/public_slug'
import { imageBytes, sha256Of } from '#tests/utils/attachments'
import { truncateDb } from '#tests/utils/db'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

/** Stores a real image on a note, bytes on disk included. */
async function storeImage(owner: User, noteId: string, bytes: Buffer = imageBytes()) {
  const attachments = await app.container.make(AttachmentService)
  const { attachment } = await attachments.store(owner, {
    id: uuidv7(),
    noteId,
    filename: 'a.png',
    mimeType: 'image/png',
    sha256: sha256Of(bytes),
    stream: Readable.from([bytes]),
    contentLength: bytes.length,
  })
  return attachment
}

async function sharedNote() {
  const owner = await UserFactory.create()
  const note = await NoteFactory.merge({ userId: owner.id }).create()
  const share = await SharedNoteFactory.merge({ userId: owner.id, noteId: note.id }).create()
  return { owner, note, share }
}

test.group('PublicShareService: note', (group) => {
  group.each.setup(() => truncateDb())

  test('gives the note behind a live link', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const { note, share } = await sharedNote()

    const found = await service.note(share.publicSlug)

    assert.equal(found.id, note.id)
    assert.equal(found.body, note.body)
  })

  test('refuses an unknown, malformed or revoked slug the same way', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const revoked = await SharedNoteFactory.apply('revoked').create()

    for (const slug of [generatePublicSlug(), 'nope', undefined, revoked.publicSlug]) {
      await assert.rejects(() => service.note(slug), SharedNoteNotFoundError)
    }
  })

  test('refuses the link of a trashed or deleted note', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const owner = await UserFactory.create()
    const trashed = await NoteFactory.apply('trashed').merge({ userId: owner.id }).create()
    const deleted = await NoteFactory.apply('deleted').merge({ userId: owner.id }).create()
    const shares = await SharedNoteFactory.merge([
      { userId: owner.id, noteId: trashed.id },
      { userId: owner.id, noteId: deleted.id },
    ]).createMany(2)

    for (const share of shares) {
      await assert.rejects(() => service.note(share.publicSlug), SharedNoteNotFoundError)
    }
  })

  test('refuses the link of a deleted account', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const owner = await UserFactory.apply('deleted').create()
    const share = await SharedNoteFactory.merge({ userId: owner.id }).create()

    await assert.rejects(() => service.note(share.publicSlug), SharedNoteNotFoundError)
  })
})

test.group('PublicShareService: attachment', (group) => {
  group.each.setup(() => truncateDb())

  test('gives an image of the shared note with its bytes', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const { owner, note, share } = await sharedNote()
    const bytes = imageBytes('image/png', 400)
    const stored = await storeImage(owner, note.id, bytes)

    const { attachment, bytes: read } = await service.attachment(share.publicSlug, stored.id)

    assert.equal(attachment.id, stored.id)
    assert.isTrue(read.equals(bytes))
  })

  test('refuses an image of another note of the same owner', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const { owner, share } = await sharedNote()
    const other = await NoteFactory.merge({ userId: owner.id }).create()
    const stored = await storeImage(owner, other.id)

    await assert.rejects(
      () => service.attachment(share.publicSlug, stored.id),
      SharedNoteNotFoundError
    )
  })

  test('refuses an image of another account', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const { share } = await sharedNote()
    const stranger = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: stranger.id }).create()
    const stored = await storeImage(stranger, note.id)

    await assert.rejects(
      () => service.attachment(share.publicSlug, stored.id),
      SharedNoteNotFoundError
    )
  })

  test('refuses a deleted, unknown, malformed or file-less image', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const { owner, note, share } = await sharedNote()
    const scope = { userId: owner.id, noteId: note.id }
    const deleted = await AttachmentFactory.apply('deleted').merge(scope).create()
    const withoutFile = await AttachmentFactory.merge(scope).create()

    for (const id of [deleted.id, withoutFile.id, uuidv7(), 'not-a-uuid', undefined]) {
      await assert.rejects(() => service.attachment(share.publicSlug, id), SharedNoteNotFoundError)
    }
  })

  test('refuses every image once the link is dead', async ({ assert }) => {
    const service = await app.container.make(PublicShareService)
    const owner = await UserFactory.create()
    const live = await NoteFactory.merge({ userId: owner.id }).create()
    const trashed = await NoteFactory.apply('trashed').merge({ userId: owner.id }).create()
    const revoked = await SharedNoteFactory.apply('revoked')
      .merge({ userId: owner.id, noteId: live.id })
      .create()
    const ofTrashed = await SharedNoteFactory.merge({
      userId: owner.id,
      noteId: trashed.id,
    }).create()
    const onLive = await storeImage(owner, live.id)
    const onTrashed = await storeImage(owner, trashed.id)

    await assert.rejects(
      () => service.attachment(revoked.publicSlug, onLive.id),
      SharedNoteNotFoundError
    )
    await assert.rejects(
      () => service.attachment(ofTrashed.publicSlug, onTrashed.id),
      SharedNoteNotFoundError
    )
    await assert.rejects(
      () => service.attachment(generatePublicSlug(), onLive.id),
      SharedNoteNotFoundError
    )
  })
})
