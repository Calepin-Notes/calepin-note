import { shareErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/**
 * Answer of the public routes to anything that is not a live link: unknown
 * or malformed slug, revoked link, trashed or deleted note, deleted
 * account, attachment of another note. One answer for all of them, so that
 * nothing about the account can be guessed.
 */
export class SharedNoteNotFoundError extends DomainException {
  constructor(message: string = 'Shared note not found') {
    super(message, { status: 404, code: shareErrorCodes.notFound })
  }
}
