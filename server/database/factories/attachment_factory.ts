import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import Attachment from '#models/attachment'
import { NoteFactory } from '#database/factories/note_factory'
import { ensureOwner, fillSyncedDefaults, onSameClient } from '#database/factories/synced_defaults'

/**
 * Attachment metadata rows (no file on disk: store one through
 * `AttachmentService` when a test needs the bytes). Owner and note
 * overridable with `.merge({ userId, noteId })`; a missing note is created
 * first, for the same owner.
 */
export const AttachmentFactory = factory
  .define(Attachment, ({ faker }) => ({
    id: uuidv7(),
    filename: `${faker.word.noun()}.png`,
    mimeType: 'image/png' as const,
    sizeBytes: faker.number.int({ min: 100, max: 50_000 }),
    sha256: faker.string.hexadecimal({ length: 64, casing: 'lower', prefix: '' }),
    revision: 1,
  }))
  .state('deleted', (attachment) => {
    attachment.deletedAt = DateTime.now()
  })
  .before('create', async (_, attachment, ctx) => {
    const userId = await ensureOwner(attachment, ctx)
    if (!attachment.noteId) {
      const note = await onSameClient(NoteFactory.merge({ userId }), ctx).create()
      attachment.noteId = note.id
    }
    await fillSyncedDefaults(attachment, ctx)
  })
  .build()
