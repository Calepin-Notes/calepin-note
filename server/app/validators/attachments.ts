import vine from '@vinejs/vine'
import { maxAttachmentFilenameLength } from '@calepin/shared'

/**
 * The upload headers of `PUT /api/attachments/:id`, read by the controller
 * into this shape (the body is the raw file, not validated here). The
 * filename is already URL-decoded.
 */
export const attachmentUploadValidator = vine.create({
  note_id: vine.string().uuid(),
  filename: vine.string().minLength(1).maxLength(maxAttachmentFilenameLength),
  sha256: vine.string().regex(/^[0-9a-fA-F]{64}$/),
})
