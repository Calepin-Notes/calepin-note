import type { DateTime } from 'luxon'
import { failedPaymentGraceDays, renewalMarginDays } from '#constants/billing'
import type { BillingSubscription } from '#types/billing'

/**
 * Until when a subscription gives the paid plan; null when it never did.
 * A period starts before its payment is made, so its end counts only while
 * the subscription is paid.
 */
export function paidUntil(subscription: BillingSubscription): DateTime | null {
  const { state, periodStart, periodEnd, endsAt, endedAt } = subscription
  switch (state) {
    case 'pending':
      return null
    case 'active': {
      const renewal = periodEnd.plus({ days: renewalMarginDays })
      return endsAt && endsAt < renewal ? endsAt : renewal
    }
    case 'late':
      return periodStart.plus({ days: failedPaymentGraceDays })
    case 'suspended':
      return periodStart
    case 'ended':
      return endedAt ?? periodEnd
  }
}

/** The latest date the subscriptions of an account give; null when none ever did. */
export function latestPaidUntil(subscriptions: readonly BillingSubscription[]): DateTime | null {
  return subscriptions
    .map(paidUntil)
    .reduce((latest, date) => (date && (!latest || date > latest) ? date : latest), null)
}

/** Whether the provider could still charge for it. */
export function isRunning(subscription: BillingSubscription): boolean {
  return subscription.state !== 'ended'
}

/**
 * Whether it stands in the way of a new purchase: it is paid, or can be
 * settled in the portal. One whose first payment was never made does not.
 */
export function blocksCheckout(subscription: BillingSubscription): boolean {
  return isRunning(subscription) && subscription.state !== 'pending'
}
