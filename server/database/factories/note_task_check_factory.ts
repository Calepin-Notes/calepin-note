import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import NoteTaskCheck from '#models/note_task_check'
import { NoteFactory } from '#database/factories/note_factory'
import { ensureOwner, onSameClient } from '#database/factories/synced_defaults'

/**
 * Tasks checked by the user; owner, note and dates overridable with
 * `.merge(…)`. A missing note is created for the owner; checked when it was
 * received unless told otherwise.
 */
export const NoteTaskCheckFactory = factory
  .define(NoteTaskCheck, () => ({ count: 1 }))
  .before('create', async (_, check, ctx) => {
    const userId = await ensureOwner(check, ctx)
    check.createdAt ??= DateTime.now()
    check.checkedAt ??= check.createdAt
    if (!check.noteId) {
      const note = await onSameClient(NoteFactory.merge({ userId }), ctx).create()
      check.noteId = note.id
    }
  })
  .build()
