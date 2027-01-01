import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import Stripe from 'stripe'
import app from '@adonisjs/core/services/app'
import BillingGateway from '#billing/billing_gateway'
import StripeBillingGateway from '#billing/stripe_billing_gateway'
import type { BillingSettings } from '#config/billing'
import { BillingProviderError } from '#exceptions/billing_errors'
import type {
  BillingEvent,
  BillingSubscription,
  CheckoutRequest,
  NewBillingCustomer,
  PortalRequest,
} from '#types/billing'

export const testBillingSettings: BillingSettings = {
  secretKey: 'sk_test_calepin',
  webhookSecret: 'whsec_calepin',
  prices: { month: 'price_month', year: 'price_year' },
}

/** Start of the current second: the provider counts in whole seconds. */
export function nowInSeconds(): DateTime {
  return DateTime.now().startOf('second')
}

/** A paid monthly subscription, in the middle of its period unless told otherwise. */
export function subscriptionOf(overrides: Partial<BillingSubscription> = {}): BillingSubscription {
  const now = nowInSeconds()
  return {
    id: 'sub_1',
    state: 'active',
    periodStart: now.minus({ days: 15 }),
    periodEnd: now.plus({ days: 15 }),
    endsAt: null,
    endedAt: null,
    latestInvoiceId: 'in_1',
    ...overrides,
  }
}

/** A payment provider held in memory: it keeps the subscriptions and records what was asked. */
export class FakeBillingGateway extends BillingGateway {
  isAvailable = true
  /** Every call fails while set, as when the provider is down. */
  isDown = false
  readonly subscriptions = new Map<string, BillingSubscription[]>()
  readonly invoices = new Map<string, string>()
  readonly customers: NewBillingCustomer[] = []
  readonly emails: Array<[string, string]> = []
  readonly checkouts: CheckoutRequest[] = []
  readonly portals: PortalRequest[] = []
  readonly cancelled: Array<['period_end' | 'now', string]> = []
  /** The real reading of the webhooks: it never goes on the network. */
  private reader = new StripeBillingGateway(
    new Stripe(testBillingSettings.secretKey),
    testBillingSettings
  )

  async createCustomer(customer: NewBillingCustomer): Promise<string> {
    this.assertUp()
    this.customers.push(customer)
    return `cus_${customer.userId}`
  }

  async updateEmail(customerId: string, email: string): Promise<void> {
    this.assertUp()
    this.emails.push([customerId, email])
  }

  async openCheckout(request: CheckoutRequest): Promise<string> {
    this.assertUp()
    this.checkouts.push(request)
    return 'https://checkout.example.test/session'
  }

  async openPortal(request: PortalRequest): Promise<string> {
    this.assertUp()
    this.portals.push(request)
    return 'https://portal.example.test/session'
  }

  async subscriptionsOf(customerId: string): Promise<BillingSubscription[]> {
    this.assertUp()
    return this.subscriptions.get(customerId) ?? []
  }

  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    this.assertUp()
    this.cancelled.push(['period_end', subscriptionId])
    this.change(subscriptionId, ({ periodEnd }) => ({ endsAt: periodEnd }))
  }

  async cancelNow(subscriptionId: string): Promise<void> {
    this.assertUp()
    this.cancelled.push(['now', subscriptionId])
    this.change(subscriptionId, () => ({ state: 'ended', endedAt: nowInSeconds() }))
  }

  async invoiceOfPayment(paymentId: string): Promise<string | null> {
    this.assertUp()
    return this.invoices.get(paymentId) ?? null
  }

  readEvent(rawBody: string, signature: string): BillingEvent {
    return this.reader.readEvent(rawBody, signature)
  }

  private change(
    subscriptionId: string,
    changes: (subscription: BillingSubscription) => Partial<BillingSubscription>
  ) {
    for (const subscription of [...this.subscriptions.values()].flat()) {
      if (subscription.id === subscriptionId) Object.assign(subscription, changes(subscription))
    }
  }

  private assertUp() {
    if (this.isDown) throw new BillingProviderError(new Error('provider down'))
  }
}

/** Swaps the payment provider for a new fake before each test of the group. */
export function useFakeBilling(group: Group): { readonly gateway: FakeBillingGateway } {
  const holder = { gateway: new FakeBillingGateway() }
  group.each.setup(() => {
    holder.gateway = new FakeBillingGateway()
    app.container.swap(BillingGateway, () => holder.gateway)
    return () => app.container.restore(BillingGateway)
  })
  return holder
}

/** Body and signature of a webhook, as Stripe sends them. */
export function signedEvent(
  event: { id: string; type: string; object: Record<string, unknown> },
  options: { secret?: string; timestamp?: number } = {}
): { payload: string; signature: string } {
  const payload = JSON.stringify(
    { id: event.id, object: 'event', type: event.type, data: { object: event.object } },
    null,
    2
  )
  const signature = new Stripe(testBillingSettings.secretKey).webhooks.generateTestHeaderString({
    payload,
    secret: options.secret ?? testBillingSettings.webhookSecret,
    ...(options.timestamp ? { timestamp: options.timestamp } : {}),
  })
  return { payload, signature }
}
