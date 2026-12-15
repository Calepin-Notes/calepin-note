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

/** A new e-mail address that is the account's current one. */
export class EmailUnchangedError extends DomainException {
  constructor(message: string = 'This is already your email address') {
    super(message, { status: 422, code: authErrorCodes.emailUnchanged })
  }
}

/** The current password asked for by an account change is wrong. */
export class WrongPasswordError extends DomainException {
  constructor(message: string = 'Incorrect current password') {
    super(message, { status: 400, code: authErrorCodes.wrongPassword })
  }
}
