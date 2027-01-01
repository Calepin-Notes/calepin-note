/**
 * Days the paid plan outlives its period while the subscription renews: the
 * time for the payment, then its event, to come through.
 */
export const renewalMarginDays = 2

/**
 * Days of paid plan left after a renewal that could not be charged, while
 * the provider tries the card again. Its retries must end within that time
 * by cancelling the subscription (`app/billing/README.md`).
 */
export const failedPaymentGraceDays = 14

/** Days the id of a handled event is kept; the provider sends one again for 30 days at most. */
export const billingEventRetentionDays = 90

/** Page of the app the payment pages come back to (issue #504 gives it its own tab). */
export const billingReturnPath = '/settings/account'
