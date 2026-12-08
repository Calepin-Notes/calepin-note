import { syncErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/**
 * The client works on another user's local data than the session's user
 * (another tab signed out and in as someone else), or did not say whose
 * data it holds: nothing is read or written.
 */
export class SessionUserMismatchError extends DomainException {
  constructor(message: string = 'The session belongs to another user') {
    super(message, { status: 409, code: syncErrorCodes.sessionUserMismatch })
  }
}
