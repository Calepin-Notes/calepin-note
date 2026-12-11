import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import SharedNote from '#models/shared_note'
import { NoteFactory } from '#database/factories/note_factory'
import { ensureOwner, fillSyncedDefaults, onSameClient } from '#database/factories/synced_defaults'
import { generatePublicSlug } from '#helpers/public_slug'

/**
 * Public links of notes. Owner and note overridable with
 * `.merge({ userId, noteId })`; a missing note is created first, for the
 * same owner. A note takes one live link at most: use the `revoked` state
 * for the older ones.
 */
export const SharedNoteFactory = factory
  .define(SharedNote, () => ({
    id: uuidv7(),
    publicSlug: generatePublicSlug(),
    revokedAt: null,
    revision: 1,
  }))
  .state('revoked', (share) => {
    share.revokedAt = DateTime.now()
    share.revision = 2
  })
  .before('create', async (_, share, ctx) => {
    const userId = await ensureOwner(share, ctx)
    if (!share.noteId) {
      const note = await onSameClient(NoteFactory.merge({ userId }), ctx).create()
      share.noteId = note.id
    }
    await fillSyncedDefaults(share, ctx)
  })
  .build()
