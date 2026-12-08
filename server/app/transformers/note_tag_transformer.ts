import type NoteTag from '#models/note_tag'
import type { NoteTag as NoteTagWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of a note-tag link: the shared `NoteTag` type.
 */
export default class NoteTagTransformer extends BaseTransformer<NoteTag> {
  toObject(): NoteTagWire {
    return {
      ...syncedBaseFields(this.resource),
      note_id: this.resource.noteId,
      tag_id: this.resource.tagId,
    }
  }
}
