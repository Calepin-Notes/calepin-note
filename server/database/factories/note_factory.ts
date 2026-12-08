import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import { noteStatuses } from '@calepin/shared'
import Note from '#models/note'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { ensureOwner, fillSyncedDefaults, onSameClient } from '#database/factories/synced_defaults'

/**
 * Notes; owner and notebook overridable with `.merge({ userId, notebookId })`.
 * A missing notebook is created first, for the same owner, so that it gets
 * the smaller sync_seq like on a real device.
 */
export const NoteFactory = factory
  .define(Note, ({ faker }) => ({
    id: uuidv7(),
    title: faker.lorem.sentence({ min: 2, max: 6 }),
    body: faker.lorem.paragraphs(2),
    status: faker.helpers.arrayElement(noteStatuses),
    pinned: faker.datatype.boolean({ probability: 0.1 }),
    trashedAt: null,
    agentUnread: false,
    revision: 1,
  }))
  .state('trashed', (note) => {
    note.trashedAt = DateTime.now()
  })
  .state('deleted', (note) => {
    note.deletedAt = DateTime.now()
  })
  .before('create', async (_, note, ctx) => {
    const userId = await ensureOwner(note, ctx)
    if (!note.notebookId) {
      const notebook = await onSameClient(NotebookFactory.merge({ userId }), ctx).create()
      note.notebookId = notebook.id
    }
    await fillSyncedDefaults(note, ctx)
  })
  .build()
