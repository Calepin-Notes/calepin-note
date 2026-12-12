import { attachmentErrorCodes, maxAttachmentBytes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/** File over `maxAttachmentBytes`. */
export class AttachmentTooLargeError extends DomainException {
  constructor(message: string = `An attachment is at most ${maxAttachmentBytes} bytes`) {
    super(message, { status: 413, code: attachmentErrorCodes.tooLarge })
  }
}

/** The account would exceed the storage quota of its plan (`PlanService.storageQuotaBytes`). */
export class AttachmentQuotaExceededError extends DomainException {
  constructor(message: string = 'Attachment storage quota exceeded') {
    super(message, { status: 413, code: attachmentErrorCodes.quotaExceeded })
  }
}

/** MIME type outside the allow-list, or bytes that are not that image type. */
export class AttachmentUnsupportedTypeError extends DomainException {
  constructor(message: string = 'Unsupported attachment type') {
    super(message, { status: 415, code: attachmentErrorCodes.unsupportedType })
  }
}

/** Received bytes do not match the announced `sha256`. */
export class AttachmentChecksumMismatchError extends DomainException {
  constructor(message: string = 'The file does not match its SHA-256') {
    super(message, { status: 422, code: attachmentErrorCodes.checksumMismatch })
  }
}

/**
 * Missing, deleted or foreign attachment, or the note it targets: the same
 * answer, so that existence cannot be guessed.
 */
export class AttachmentNotFoundError extends DomainException {
  constructor(message: string = 'Attachment not found') {
    super(message, { status: 404, code: attachmentErrorCodes.notFound })
  }
}

/** The id already holds a file with another `sha256`, or a deleted attachment. */
export class AttachmentConflictError extends DomainException {
  constructor(message: string = 'This attachment id is already used') {
    super(message, { status: 409, code: attachmentErrorCodes.conflict })
  }
}
