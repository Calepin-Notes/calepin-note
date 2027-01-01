import Stripe from 'stripe'
import type { ApplicationService } from '@adonisjs/core/types'
import BillingGateway from '#billing/billing_gateway'
import DisabledBillingGateway from '#billing/disabled_billing_gateway'
import StripeBillingGateway from '#billing/stripe_billing_gateway'
import billingConfig, { type BillingSettings } from '#config/billing'

/** Stripe with its keys, or nothing to sell without them. */
export function createBillingGateway(settings: BillingSettings | null): BillingGateway {
  if (!settings) return new DisabledBillingGateway()
  // The API version is the one this release of the library was written for.
  const stripe = new Stripe(settings.secretKey, { timeout: 10_000, maxNetworkRetries: 2 })
  return new StripeBillingGateway(stripe, settings)
}

/** Binds the payment provider: one client for the whole process. */
export default class BillingProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(BillingGateway, () => createBillingGateway(billingConfig))
  }
}
