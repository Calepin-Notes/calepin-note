import { tokenErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/**
 * Missing token, or a token of another account: the same answer, so that
 * its existence cannot be guessed.
 */
export class AccessTokenNotFoundError extends DomainException {
  constructor(message: string = 'Token not found') {
    super(message, { status: 404, code: tokenErrorCodes.tokenNotFound })
  }
}

export class AccessTokenNameTakenError extends DomainException {
  constructor(message: string = 'A token with this name already exists') {
    super(message, { status: 409, code: tokenErrorCodes.tokenNameTaken })
  }
}

/** The account holds as many MCP tokens as its plan allows (`PlanService.maxAccessTokens`). */
export class AccessTokenLimitReachedError extends DomainException {
  constructor(message: string = 'Your plan allows no more tokens') {
    super(message, { status: 403, code: tokenErrorCodes.tokenLimitReached })
  }
}
