import type Note from '#models/note'
import type { Note as NoteWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'
import { toIsoDateTimeOrNull } from '#helpers/iso_date_time'

/**
 * Wire shape of a note: the shared `Note` type.
 */
export default class NoteTransformer extends BaseTransformer<Note> {
  toObject(): NoteWire {
    return {
      ...syncedBaseFields(this.resource),
      title: this.resource.title,
      body: this.resource.body,
      status: this.resource.status,
      pinned: this.resource.pinned,
      notebook_id: this.resource.notebookId,
      trashed_at: toIsoDateTimeOrNull(this.resource.trashedAt),
      agent_unread: this.resource.agentUnread,
    }
  }
}
