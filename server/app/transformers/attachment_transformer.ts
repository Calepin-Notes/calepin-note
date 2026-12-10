import type Attachment from '#models/attachment'
import type { Attachment as AttachmentWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of an attachment: the shared `Attachment` type. Metadata only:
 * neither the bytes nor the storage path ever leave the server this way.
 */
export default class AttachmentTransformer extends BaseTransformer<Attachment> {
  toObject(): AttachmentWire {
    return {
      ...syncedBaseFields(this.resource),
      note_id: this.resource.noteId,
      filename: this.resource.filename,
      mime_type: this.resource.mimeType,
      size_bytes: this.resource.sizeBytes,
      sha256: this.resource.sha256,
    }
  }
}
