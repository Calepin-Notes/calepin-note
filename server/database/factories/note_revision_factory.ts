import factory from '@adonisjs/lucid/factories'
import { appRevisionAuthor } from '@calepin/shared'
import NoteRevision from '#models/note_revision'
import { NoteFactory } from '#database/factories/note_factory'
import { ensureOwner, onSameClient } from '#database/factories/synced_defaults'

/**
 * History entries; owner and note overridable with
 * `.merge({ userId, noteId })`. A missing note is created for the owner.
 */
export const NoteRevisionFactory = factory
  .define(NoteRevision, ({ faker }) => ({
    revision: 1,
    title: faker.lorem.sentence({ min: 2, max: 6 }),
    body: faker.lorem.paragraphs(2),
    author: appRevisionAuthor.name,
    authorKind: appRevisionAuthor.kind,
  }))
  .before('create', async (_, revision, ctx) => {
    const userId = await ensureOwner(revision, ctx)
    if (!revision.noteId) {
      const note = await onSameClient(NoteFactory.merge({ userId }), ctx).create()
      revision.noteId = note.id
    }
  })
  .build()
