/**
 * Days an attachment stays without any reference before it is deleted, and
 * days the file of a deleted one is kept (its note may come back with a
 * late push), by `node ace attachments:purge-unused`.
 */
export const unusedAttachmentRetentionDays = 30

/** A file without any row is left alone this long: its upload may not be committed yet. */
export const strayFileGraceHours = 24
