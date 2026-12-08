import { noteErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/**
 * Missing note, or a note of another user: the same answer, so that its
 * existence cannot be guessed.
 */
export class NoteNotFoundError extends DomainException {
  constructor(message: string = 'Note not found') {
    super(message, { status: 404, code: noteErrorCodes.noteNotFound })
  }
}

export class NoteRevisionNotFoundError extends DomainException {
  constructor(message: string = 'Note revision not found') {
    super(message, { status: 404, code: noteErrorCodes.revisionNotFound })
  }
}
