import type NoteRevision from '#models/note_revision'
import type { NoteRevisionSummary } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { toIsoDateTime } from '#helpers/iso_date_time'

/**
 * One entry of a history listing: the shared `NoteRevisionSummary`, without
 * the body (fetched one revision at a time) nor the owner.
 */
export default class NoteRevisionSummaryTransformer extends BaseTransformer<NoteRevision> {
  toObject(): NoteRevisionSummary {
    return {
      id: this.resource.id,
      note_id: this.resource.noteId,
      revision: this.resource.revision,
      title: this.resource.title,
      author: this.resource.author,
      author_kind: this.resource.authorKind,
      created_at: toIsoDateTime(this.resource.createdAt),
      body_length: this.resource.bodyLength,
    }
  }
}
