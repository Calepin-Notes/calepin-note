import type Attachment from '#models/attachment'

/** An attachment with its bytes, ready to be sent. */
export interface AttachmentFile {
  attachment: Attachment
  bytes: Buffer
}
