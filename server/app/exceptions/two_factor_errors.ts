import { twoFactorErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

export class InvalidTwoFactorCodeError extends DomainException {
  constructor(message: string = 'Invalid code') {
    super(message, { status: 401, code: twoFactorErrorCodes.invalidCode })
  }
}

export class TwoFactorChallengeExpiredError extends DomainException {
  constructor(message: string = 'Sign in again') {
    super(message, { status: 401, code: twoFactorErrorCodes.challengeExpired })
  }
}

export class TwoFactorAlreadyEnabledError extends DomainException {
  constructor(message: string = 'Two-factor authentication is already on') {
    super(message, { status: 409, code: twoFactorErrorCodes.alreadyEnabled })
  }
}

export class TwoFactorNotEnabledError extends DomainException {
  constructor(message: string = 'Two-factor authentication is not on') {
    super(message, { status: 409, code: twoFactorErrorCodes.notEnabled })
  }
}
