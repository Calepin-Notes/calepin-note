import { billingErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/** No payment provider is configured on this server. */
export class BillingUnavailableError extends DomainException {
  constructor(message: string = 'Payments are not available on this server') {
    super(message, { status: 503, code: billingErrorCodes.unavailable })
  }
}

/** The payment provider refused a request or did not answer; `cause` holds its error. */
export class BillingProviderError extends DomainException {
  constructor(cause: unknown, message: string = 'The payment service did not answer') {
    super(message, { status: 502, code: billingErrorCodes.providerFailed, cause })
  }
}

/** The account already has the paid plan. */
export class AlreadySubscribedError extends DomainException {
  constructor(message: string = 'This account already has a subscription') {
    super(message, { status: 409, code: billingErrorCodes.alreadySubscribed })
  }
}

/** The account never opened a checkout: there is nothing to manage. */
export class NoBillingCustomerError extends DomainException {
  constructor(message: string = 'This account has no subscription to manage') {
    super(message, { status: 404, code: billingErrorCodes.noCustomer })
  }
}

/** A webhook that does not come from the payment provider, or is too old. */
export class InvalidWebhookSignatureError extends DomainException {
  constructor(message: string = 'Invalid webhook signature') {
    super(message, { status: 400, code: billingErrorCodes.invalidSignature })
  }
}
