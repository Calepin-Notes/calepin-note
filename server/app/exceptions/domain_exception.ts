import { Exception } from '@adonisjs/core/exceptions'

/**
 * Base class of expected business errors. The exception handler renders them
 * as `{ message, code }` with their HTTP status and does not report them.
 */
export default class DomainException extends Exception {
  /**
   * Extra fields of the error body, next to `message` and `code` (which
   * they cannot replace). None by default.
   */
  get details(): Record<string, unknown> {
    return {}
  }
}
