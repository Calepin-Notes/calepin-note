import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when an owned model is read or written without an owner scope.
 * Always a bug: never caught, never shown to users.
 */
export default class UnscopedOwnedQueryException extends Exception {
  static status = 500
  static code = 'E_UNSCOPED_OWNED_QUERY'

  constructor(modelName: string) {
    super(`Query on owned model "${modelName}" must be scoped to its owner`)
  }
}
