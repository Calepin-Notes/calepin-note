/** Outcome of a purge of unused attachments. */
export interface AttachmentPurgeOutcome {
  /** Attachments deleted: nothing referenced them for the whole window. */
  deleted: number
  /** Files removed from the disk. */
  files: number
  /** Accounts whose purge failed, tried again on the next run. */
  failed: number
}

/** A file of a user's attachment directory. */
export interface StoredFile {
  name: string
  /** Attachment id; null for a temporary file left by a cut write. */
  id: string | null
  modifiedAt: Date
}
