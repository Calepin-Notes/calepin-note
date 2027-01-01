import Stripe from 'stripe'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import BillingGateway from '#billing/billing_gateway'
import type { BillingSettings } from '#config/billing'
import { BillingProviderError, InvalidWebhookSignatureError } from '#exceptions/billing_errors'
import type {
  BillingEvent,
  BillingSubscription,
  CheckoutRequest,
  NewBillingCustomer,
  PortalRequest,
  SubscriptionState,
} from '#types/billing'

/** Most objects Stripe answers per page: far more than one customer ever has. */
const pageSize = 100

const states: Record<string, SubscriptionState> = {
  incomplete: 'pending',
  trialing: 'active',
  active: 'active',
  past_due: 'late',
  unpaid: 'suspended',
  paused: 'suspended',
  canceled: 'ended',
}

/**
 * Stripe, with Managed Payments: Stripe is the seller of record, bills the
 * customer and handles the taxes of each country. Managed Payments cannot be
 * added to a subscription later, so every checkout asks for it: Stripe
 * refuses the page when the account is not allowed to use it.
 */
export default class StripeBillingGateway extends BillingGateway {
  readonly isAvailable = true

  constructor(
    private stripe: Stripe,
    private settings: BillingSettings
  ) {
    super()
  }

  async createCustomer({ userId, email }: NewBillingCustomer): Promise<string> {
    const customer = await this.call(() =>
      this.stripe.customers.create(
        { email, metadata: { user_id: userId } },
        { idempotencyKey: `customer:${userId}:${email}` }
      )
    )
    return customer.id
  }

  async updateEmail(customerId: string, email: string): Promise<void> {
    await this.call(() => this.stripe.customers.update(customerId, { email }))
  }

  async openCheckout(request: CheckoutRequest): Promise<string> {
    await this.closeOpenCheckouts(request.customerId)
    const session = await this.call(() =>
      this.stripe.checkout.sessions.create({
        mode: 'subscription',
        managed_payments: { enabled: true },
        customer: request.customerId,
        line_items: [{ price: this.settings.prices[request.interval], quantity: 1 }],
        locale: request.locale ?? 'auto',
        success_url: request.successUrl,
        cancel_url: request.cancelUrl,
      })
    )
    if (!session.url) throw new BillingProviderError(new Error('checkout session without a page'))
    return session.url
  }

  async openPortal({ customerId, locale, returnUrl }: PortalRequest): Promise<string> {
    const session = await this.call(() =>
      this.stripe.billingPortal.sessions.create({
        customer: customerId,
        locale: locale ?? 'auto',
        return_url: returnUrl,
      })
    )
    return session.url
  }

  async subscriptionsOf(customerId: string): Promise<BillingSubscription[]> {
    const { data } = await this.call(() =>
      this.stripe.subscriptions.list({ customer: customerId, status: 'all', limit: pageSize })
    )
    // Their first payment was never made and no longer can be.
    return data
      .filter((subscription) => subscription.status !== 'incomplete_expired')
      .map(toBillingSubscription)
  }

  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    await this.call(() =>
      this.stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true })
    )
  }

  async cancelNow(subscriptionId: string): Promise<void> {
    await this.call(() => this.stripe.subscriptions.cancel(subscriptionId))
  }

  async invoiceOfPayment(paymentId: string): Promise<string | null> {
    const { data } = await this.call(() =>
      this.stripe.invoicePayments.list({
        payment: { type: 'payment_intent', payment_intent: paymentId },
        limit: 1,
      })
    )
    return data[0] ? idOf(data[0].invoice) : null
  }

  readEvent(rawBody: string, signature: string): BillingEvent {
    try {
      const event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.settings.webhookSecret
      )
      return toBillingEvent(event)
    } catch (error) {
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        throw new InvalidWebhookSignatureError()
      }
      throw error
    }
  }

  /** Two pages left open could both be paid: only the latest one stays. */
  private async closeOpenCheckouts(customerId: string): Promise<void> {
    const { data } = await this.call(() =>
      this.stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: pageSize })
    )
    for (const { id } of data) {
      await this.call(() => this.stripe.checkout.sessions.expire(id))
    }
  }

  /** Logs a failure with what Stripe's support asks for, never with the customer's data. */
  private async call<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request()
    } catch (error) {
      if (!(error instanceof Stripe.errors.StripeError)) throw error
      const { type, code, statusCode, requestId, param } = error
      logger.error({ type, code, statusCode, requestId, param }, 'stripe request failed')
      throw new BillingProviderError(error)
    }
  }
}

function idOf(reference: string | { id: string }): string {
  return typeof reference === 'string' ? reference : reference.id
}

function dateOf(seconds: number | null): DateTime | null {
  return seconds === null ? null : DateTime.fromSeconds(seconds)
}

function toBillingSubscription(subscription: Stripe.Subscription): BillingSubscription {
  // One price per subscription, hence one item: the period is its own.
  const item = subscription.items.data[0]
  if (!item) throw new Error(`Subscription ${subscription.id} has no item`)
  const periodEnd = DateTime.fromSeconds(item.current_period_end)
  return {
    id: subscription.id,
    // A status added later gives nothing until the app knows it.
    state: states[subscription.status] ?? 'suspended',
    periodStart: DateTime.fromSeconds(item.current_period_start),
    periodEnd,
    endsAt:
      dateOf(subscription.cancel_at) ?? (subscription.cancel_at_period_end ? periodEnd : null),
    endedAt: dateOf(subscription.ended_at),
    latestInvoiceId: subscription.latest_invoice ? idOf(subscription.latest_invoice) : null,
  }
}

/** Only says whom to look up: the state is always read again, whatever the order of the events. */
function toBillingEvent(event: Stripe.Event): BillingEvent {
  const ignored = { id: event.id, type: event.type, customerId: null, refundedPaymentId: null }
  switch (event.type) {
    case 'checkout.session.completed':
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const { customer } = event.data.object
      return { ...ignored, customerId: customer ? idOf(customer) : null }
    }
    case 'charge.refunded': {
      const { customer, refunded, payment_intent: payment } = event.data.object
      if (!customer || !refunded || !payment) return ignored
      return { ...ignored, customerId: idOf(customer), refundedPaymentId: idOf(payment) }
    }
    default:
      return ignored
  }
}
