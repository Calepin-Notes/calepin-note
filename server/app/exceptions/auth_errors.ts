import { authErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

export class InvalidCredentialsError extends DomainException {
  constructor(message: string = 'Invalid credentials') {
    super(message, { status: 400, code: authErrorCodes.invalidCredentials })
  }
}

export class RegistrationClosedError extends DomainException {
  constructor(message: string = 'Registration is closed') {
    super(message, { status: 403, code: authErrorCodes.registrationClosed })
  }
}

export class InvalidTokenError extends DomainException {
  constructor(message: string = 'Invalid or expired link') {
    super(message, { status: 400, code: authErrorCodes.invalidToken })
  }
}

export class EmailTakenError extends DomainException {
  constructor(message: string = 'Email already registered') {
    super(message, { status: 409, code: authErrorCodes.emailTaken })
  }
}
