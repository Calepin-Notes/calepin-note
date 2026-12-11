import type Note from '#models/note'
import type { PublicSharedNote } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { toIsoDateTime } from '#helpers/iso_date_time'

/**
 * What a visitor of a public link receives: the shared `PublicSharedNote`
 * type, the text of the note and nothing else. Fields are listed one by
 * one on purpose: no id, owner, notebook, status or flag of the note may
 * ever be added here by spreading the row.
 */
export default class PublicSharedNoteTransformer extends BaseTransformer<Note> {
  toObject(): PublicSharedNote {
    return {
      title: this.resource.title,
      body: this.resource.body,
      updated_at: toIsoDateTime(this.resource.updatedAt),
    }
  }
}
