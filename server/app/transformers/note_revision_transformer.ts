import type NoteRevision from '#models/note_revision'
import type { NoteRevision as NoteRevisionWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { toIsoDateTime } from '#helpers/iso_date_time'

/**
 * One entry of a note's history: the shared `NoteRevision` type. The owner
 * is not exposed.
 */
export default class NoteRevisionTransformer extends BaseTransformer<NoteRevision> {
  toObject(): NoteRevisionWire {
    return {
      id: this.resource.id,
      note_id: this.resource.noteId,
      revision: this.resource.revision,
      title: this.resource.title,
      body: this.resource.body,
      author: this.resource.author,
      author_kind: this.resource.authorKind,
      created_at: toIsoDateTime(this.resource.createdAt),
    }
  }
}
