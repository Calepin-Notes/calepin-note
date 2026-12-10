/** Request headers of the upload (the media type travels in `Content-Type`). */
export const attachmentHeaders = {
  noteId: 'x-attachment-note-id',
  filename: 'x-attachment-filename',
  sha256: 'x-attachment-sha256',
} as const

/** Upload headers of `PUT /api/attachments/:id`, as validated data. */
export interface AttachmentHeaderData {
  note_id: string | undefined
  filename: string | undefined
  sha256: string | undefined
}

/**
 * Decodes a URL-encoded header value. A malformed escape yields the raw
 * value, which the validator then judges like any other text.
 */
export function decodeHeader(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** The three upload headers, ready for the validator. */
export function readAttachmentHeaders(
  header: (name: string) => string | undefined
): AttachmentHeaderData {
  return {
    note_id: header(attachmentHeaders.noteId)?.trim(),
    filename: decodeHeader(header(attachmentHeaders.filename)),
    sha256: header(attachmentHeaders.sha256)?.trim(),
  }
}
