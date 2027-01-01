import type { DateTime } from 'luxon'
import type { BillingInterval, Locale } from '@calepin/shared'

/**
 * What a subscription is worth, whatever the provider calls it:
 * - `pending`: the first payment was never made;
 * - `active`: paid;
 * - `late`: a renewal could not be charged, the provider tries again;
 * - `suspended`: unpaid for good or paused, though not cancelled;
 * - `ended`: cancelled, it cannot start again.
 */
export type SubscriptionState = 'pending' | 'active' | 'late' | 'suspended' | 'ended'

/** A subscription as read from the provider. */
export interface BillingSubscription {
  id: string
  state: SubscriptionState
  periodStart: DateTime
  periodEnd: DateTime
  /** When it is set to stop by itself; null while it renews. */
  endsAt: DateTime | null
  /** When it ended; null until then. */
  endedAt: DateTime | null
  latestInvoiceId: string | null
}

/** A verified event of the provider, reduced to what the app reads from it. */
export interface BillingEvent {
  id: string
  type: string
  /** Customer it is about; null for an event the app does not follow. */
  customerId: string | null
  /** Payment refunded in full, on a refund only. */
  refundedPaymentId: string | null
}

export interface NewBillingCustomer {
  userId: string
  email: string
}

export interface CheckoutRequest {
  customerId: string
  interval: BillingInterval
  locale: Locale | null
  successUrl: string
  cancelUrl: string
}

export interface PortalRequest {
  customerId: string
  locale: Locale | null
  returnUrl: string
}

/** Outcome of the nightly check of the subscriptions. */
export interface BillingReconcileOutcome {
  checked: number
  /** Accounts that failed, tried again on the next run. */
  failed: number
}
