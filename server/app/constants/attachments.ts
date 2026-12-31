/**
 * Days an attachment stays without any reference before it is deleted, and
 * days the file of a deleted one is kept (its note may come back with a
 * late push), by `node ace attachments:purge-unused`.
 */
export const unusedAttachmentRetentionDays = 30

/** A file without any row is left alone this long: its upload may not be committed yet. */
export const strayFileGraceHours = 24

/**
 * Largest image `read_attachment` shows to an agent, in bytes. Models refuse
 * an image over about 5 MB of base64 text, which is 3.75 MB of file.
 */
export const maxAgentImageBytes = 3.5 * 1024 * 1024
