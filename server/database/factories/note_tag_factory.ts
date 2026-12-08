import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import NoteTag from '#models/note_tag'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { ensureOwner, fillSyncedDefaults, onSameClient } from '#database/factories/synced_defaults'

/**
 * Note-tag links; a missing note or tag is created for the same owner.
 */
export const NoteTagFactory = factory
  .define(NoteTag, () => ({
    id: uuidv7(),
    revision: 1,
  }))
  .before('create', async (_, link, ctx) => {
    const userId = await ensureOwner(link, ctx)
    if (!link.noteId) {
      const note = await onSameClient(NoteFactory.merge({ userId }), ctx).create()
      link.noteId = note.id
    }
    if (!link.tagId) {
      const tag = await onSameClient(TagFactory.merge({ userId }), ctx).create()
      link.tagId = tag.id
    }
    await fillSyncedDefaults(link, ctx)
  })
  .build()
