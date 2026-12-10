import { compose } from '@adonisjs/core/helpers'
import { AttachmentSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Metadata of an image attached to a note (SPEC §5, phase 9). Written by the
 * server only, when the file is uploaded; the bytes live on disk (see
 * `AttachmentStorage`). Read and written only through `OwnedRepository`;
 * relations are not declared on purpose: a preload would bypass the owner
 * scope.
 */
export default class Attachment extends compose(AttachmentSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
