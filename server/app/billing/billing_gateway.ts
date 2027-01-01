import type {
  BillingEvent,
  BillingSubscription,
  CheckoutRequest,
  NewBillingCustomer,
  PortalRequest,
} from '#types/billing'

/**
 * The payment provider (SPEC §9), bound in `providers/billing_provider.ts`:
 * Stripe, or `DisabledBillingGateway` without its keys. Tests swap it for a
 * fake. Its failures are `BillingProviderError`.
 */
export default abstract class BillingGateway {
  /** Whether this server can sell the paid plan. */
  abstract readonly isAvailable: boolean

  /** Creates the customer of an account and answers its id; the same one when asked twice in a row. */
  abstract createCustomer(customer: NewBillingCustomer): Promise<string>

  /** Gives the customer the account's current address, used for the receipts. */
  abstract updateEmail(customerId: string, email: string): Promise<void>

  /** Address of a new payment page. Those left open before it stop working. */
  abstract openCheckout(request: CheckoutRequest): Promise<string>

  /** Address of the page where the customer changes card, reads invoices or cancels. */
  abstract openPortal(request: PortalRequest): Promise<string>

  /** Every subscription of the customer as it is now, ended ones included. */
  abstract subscriptionsOf(customerId: string): Promise<BillingSubscription[]>

  /** Stops the renewal: the period already paid runs to its end. */
  abstract cancelAtPeriodEnd(subscriptionId: string): Promise<void>

  /** Ends the subscription at once, without a refund. */
  abstract cancelNow(subscriptionId: string): Promise<void>

  /** The invoice a payment settled; null when it settled none. */
  abstract invoiceOfPayment(paymentId: string): Promise<string | null>

  /**
   * Checks the signature of a webhook against its raw body and reads it.
   * Throws `InvalidWebhookSignatureError`.
   */
  abstract readEvent(rawBody: string, signature: string): BillingEvent
}
