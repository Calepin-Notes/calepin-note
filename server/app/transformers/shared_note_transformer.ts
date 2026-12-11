import type SharedNote from '#models/shared_note'
import type { SharedNote as SharedNoteWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'
import { toIsoDateTimeOrNull } from '#helpers/iso_date_time'

/**
 * Wire shape of a public link, for its owner (API answer and pull): the
 * shared `SharedNote` type.
 */
export default class SharedNoteTransformer extends BaseTransformer<SharedNote> {
  toObject(): SharedNoteWire {
    return {
      ...syncedBaseFields(this.resource),
      note_id: this.resource.noteId,
      public_slug: this.resource.publicSlug,
      revoked_at: toIsoDateTimeOrNull(this.resource.revokedAt),
    }
  }
}
