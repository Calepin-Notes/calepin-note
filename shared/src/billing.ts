/**
 * Billing contract (SPEC §9, « Offre payante »): the paid plan is bought and
 * managed on the payment provider's own pages. The server answers their
 * address; the app opens it.
 */

/** How often the paid plan is billed. */
export const billingIntervals = ['month', 'year'] as const
export type BillingInterval = (typeof billingIntervals)[number]

/** Body of `POST /api/billing/checkout`. */
export interface BillingCheckoutInput {
  interval: BillingInterval
}

/** Answer of `POST /api/billing/checkout` and `POST /api/billing/portal`. */
export interface BillingPageResponse {
  /** Page of the payment provider to open, valid for a short time. */
  url: string
}

/** Error codes of the billing API (`{ message, code }` bodies). */
export const billingErrorCodes = {
  /** HTTP 503: this server sells nothing (no payment provider configured). */
  unavailable: 'E_BILLING_UNAVAILABLE',
  /** HTTP 502: the payment provider failed or did not answer. */
  providerFailed: 'E_BILLING_PROVIDER_FAILED',
  /** HTTP 409: the account already has the paid plan; it is managed in the portal. */
  alreadySubscribed: 'E_BILLING_ALREADY_SUBSCRIBED',
  /** HTTP 404: the account never went through a payment, it has no portal. */
  noCustomer: 'E_BILLING_NO_CUSTOMER',
  /** HTTP 400: a webhook whose signature is missing, wrong or too old. */
  invalidSignature: 'E_BILLING_INVALID_SIGNATURE',
} as const
export type BillingErrorCode = (typeof billingErrorCodes)[keyof typeof billingErrorCodes]
